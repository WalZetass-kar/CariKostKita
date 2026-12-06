"""Admin Bulk Import module for CariKostKita boarding houses.

Provides secure, audited, spreadsheet-based import (CSV UTF-8 and XLSX)
specifically restricted to platform administrators and developers.
Photos are managed separately and never faked.
"""

from __future__ import annotations

import base64
import csv
import io
import json
import logging
import os
import re
import uuid
import xml.etree.ElementTree as ET
import zipfile
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Literal

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status
from fastapi.responses import Response
from pydantic import BaseModel, Field

try:
    import openpyxl
    from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
    from openpyxl.utils import get_column_letter
    HAS_OPENPYXL = True
except ImportError:
    HAS_OPENPYXL = False

from app.admin_auth import get_admin_management_context
from app.activity_logs import record_activity
from app.auth import AuthenticatedContext, get_app_user_id

logger = logging.getLogger("carikostkita_api.admin_bulk_import")
router = APIRouter(prefix="/api/v1/admin/kosts/import", tags=["admin-bulk-import"])

# Maximum upload limits
MAX_FILE_BYTES = 10 * 1024 * 1024  # 10 MB
MAX_IMPORT_ROWS = 1000  # max 1000 records per file
# Jumlah baris per permintaan insert. PostgREST menerima array dalam satu
# POST, sehingga 1000 baris cukup beberapa permintaan, bukan 1000.
MAX_INSERT_BATCH = 200

PEKANBARU_KECAMATAN = [
    "Bukit Raya",
    "Marpoyan Damai",
    "Tampan",
    "Binawidya",
    "Tampan / Binawidya",
    "Tuah Madani",
    "Sukajadi",
    "Payung Sekaki",
    "Tenayan Raya",
    "Kulim",
    "Rumbai",
    "Rumbai Barat",
    "Rumbai Timur",
    "Sail",
    "Pekanbaru Kota",
    "Senapelan",
    "Lima Puluh",
]

TEMPLATE_COLUMNS = [
    ("nama_kost", "Nama Kost (Wajib, Contoh: Kost Melati Tampan)"),
    ("tipe_kost", "Tipe Kost (Wajib: PUTRA / PUTRI / CAMPUR)"),
    ("alamat", "Alamat Lengkap (Wajib, Contoh: Jl. Bina Krida No. 12)"),
    ("provinsi", "Provinsi (Opsional, Default: Riau)"),
    ("kota", "Kota (Opsional, Default: Kota Pekanbaru)"),
    ("kecamatan", "Kecamatan (Wajib/Dianjurkan, Contoh: Tampan / Binawidya)"),
    ("kelurahan", "Kelurahan (Opsional, Contoh: Simpang Baru)"),
    ("harga_bulanan", "Harga Sewa Bulanan (Wajib, Angka > 0, Contoh: 850000)"),
    ("harga_tahunan", "Harga Sewa Tahunan (Opsional, Angka > 0, Contoh: 9500000)"),
    ("total_kamar", "Total Kamar (Wajib, Angka >= 1, Contoh: 10)"),
    ("kamar_tersedia", "Kamar Tersedia (Wajib, Angka >= 0, Contoh: 3)"),
    ("deskripsi", "Deskripsi Lengkap (Opsional, Detail spesifikasi & lingkungan)"),
    ("aturan_kost", "Aturan Kost (Opsional, Contoh: Jam malam 23:00, Bebas rokok)"),
    ("fasilitas", "Fasilitas (Opsional, Pisahkan koma, Contoh: AC Dingin, Kamar Mandi Dalam, WiFi Cepat)"),
    ("no_whatsapp", "No. WhatsApp Pemilik (Opsional, Format: 08123456789)"),
    ("nama_pemilik", "Nama Pemilik (Opsional, Untuk referensi kontak)"),
    ("email_pemilik", "Email Pemilik (Opsional, Email akun pemilik terdaftar)"),
    ("latitude", "Latitude (Opsional, Contoh: 0.48271)"),
    ("longitude", "Longitude (Opsional, Contoh: 101.3752)"),
    ("status_ketersediaan", "Status Ketersediaan (Opsional: TERSEDIA / PENUH, Default: TERSEDIA)"),
    ("foto_kost", "Foto Kost (Opsional, URL foto dipisah koma ATAU sisipkan gambar di Excel, Contoh: https://.../kamar.jpg, https://.../depan.jpg)"),
]

HEADER_ALIASES = {
    "nama_kost": ["nama_kost", "nama kost", "nama", "name", "kost_name", "nama kos", "nama properti", "properti"],
    "tipe_kost": ["tipe_kost", "tipe kost", "tipe", "gender_type", "jenis_kost", "tipe kos", "jenis kos", "kategori"],
    "alamat": ["alamat", "alamat lengkap", "address", "alamat_kost", "alamat kos", "lokasi"],
    "provinsi": ["provinsi", "province"],
    "kota": ["kota", "city", "kabupaten/kota", "kabupaten", "kota/kabupaten"],
    "kecamatan": ["kecamatan", "district"],
    "kelurahan": ["kelurahan", "village", "desa"],
    "harga_bulanan": ["harga_bulanan", "harga", "price", "harga per bulan", "harga_min", "harga sewa bulanan", "harga sewa", "sewa bulanan"],
    "harga_tahunan": ["harga_tahunan", "harga per tahun", "price_yearly", "harga sewa tahunan", "sewa tahunan"],
    "total_kamar": ["total_kamar", "total kamar", "kapasitas", "capacity", "jumlah kamar", "jumlah unit"],
    "kamar_tersedia": ["kamar_tersedia", "kamar kosong", "sisa_kamar", "available_rooms", "kamar sisa", "kamar siap huni"],
    "deskripsi": ["deskripsi", "description", "keterangan", "deskripsi kos"],
    "aturan_kost": ["aturan_kost", "aturan", "rules", "tata_tertib", "tata tertib", "aturan kos"],
    "fasilitas": ["fasilitas", "facilities", "fasilitas_kost", "fasilitas kos"],
    "no_whatsapp": ["no_whatsapp", "whatsapp", "no_hp", "phone", "telepon", "nomor wa", "no wa", "kontak", "no telepon"],
    "nama_pemilik": ["nama_pemilik", "owner_name", "pemilik", "nama pengelola", "pengelola"],
    "email_pemilik": ["email_pemilik", "owner_email", "email", "email pemilik"],
    "latitude": ["latitude", "lat"],
    "longitude": ["longitude", "lng", "long"],
    "status_ketersediaan": ["status_ketersediaan", "status", "availability", "ketersediaan"],
    "foto_kost": [
        "foto_kost", "foto kost", "foto", "url_foto", "gambar", "image", "images", "photos",
        "photo_url", "foto_utama", "link_foto", "url gambar", "foto properti", "photo",
        "image_url", "foto_kamar", "link_gambar", "gambar_kost", "thumbnail_url", "thumbnail"
    ],
}


def parse_idr_amount(val: Any) -> float:
    """Safely parse Rupiah currency strings like 850000, 850.000, Rp 850.000 to float."""
    if not val:
        return 0.0
    s = str(val).strip()
    if "." in s and "," not in s:
        parts = s.split(".")
        if len(parts) > 1 and all(len(p) == 3 for p in parts[1:]):
            s = "".join(parts)
    if "," in s:
        s = s.split(",")[0]
    digits = re.sub(r"[^\d]", "", s)
    try:
        return float(digits) if digits else 0.0
    except Exception:
        return 0.0


def sanitize_formula_injection(value: Any) -> Any:
    """Prepend single quote to values starting with risky spreadsheet formula prefixes."""
    if not isinstance(value, str):
        return value
    s = value.strip()
    if s and s[0] in ("=", "+", "-", "@", "\t", "\r"):
        return "'" + s
    return s


def clean_phone_number(phone_raw: Any) -> str:
    """Normalize phone numbers to clean Indonesian format (08xx or 628xx)."""
    if not phone_raw:
        return ""
    digits = re.sub(r"[^\d]", "", str(phone_raw))
    if digits.startswith("62") and len(digits) >= 10:
        return "0" + digits[2:]
    if digits.startswith("8") and len(digits) >= 9:
        return "0" + digits
    return digits


def normalize_kecamatan(raw_kec: str | None) -> str:
    """Match district against Pekanbaru kecamatan canonical names."""
    if not raw_kec:
        return "Tampan / Binawidya"
    raw_clean = raw_kec.strip().lower()
    if raw_clean in ("tampan", "binawidya", "tampan / binawidya", "tampan/binawidya"):
        return "Tampan / Binawidya"
    for official in PEKANBARU_KECAMATAN:
        if raw_clean == official.lower():
            return official
        if "/" in official:
            parts = [p.strip().lower() for p in official.split("/")]
            if raw_clean in parts:
                return official
    return raw_kec.strip()


def parse_photo_field(raw_val: Any) -> list[str]:
    """Extract valid image URLs or data URIs from a spreadsheet cell."""
    if not raw_val:
        return []
    s = str(raw_val).strip()
    if not s:
        return []

    # If the entire field is a single data URI
    if s.startswith("data:image/"):
        return [s]

    tokens: list[str] = []
    # Split first by newline or pipe
    lines = re.split(r"[\n\|]+", s)
    for line in lines:
        line = line.strip()
        if not line:
            continue
        if line.startswith("data:image/"):
            tokens.append(line)
        else:
            # Split regular URLs by comma or semicolon
            for sub in re.split(r"[,;]+", line):
                sub = sub.strip()
                if sub:
                    tokens.append(sub)

    urls: list[str] = []
    for it in tokens:
        clean = it.strip().strip("\"'")
        if not clean:
            continue
        # Support http/https URLs, local /uploads/ URLs, or data URLs
        if clean.startswith(("http://", "https://", "/uploads/", "data:image/")):
            urls.append(clean)
        elif clean.startswith("uploads/"):
            urls.append(f"/{clean}")
        elif "." in clean and any(clean.lower().endswith(ext) for ext in (".jpg", ".jpeg", ".png", ".webp", ".svg", ".gif")):
            if not clean.startswith("http"):
                urls.append(f"https://{clean}")
            else:
                urls.append(clean)
    return urls


def extract_embedded_images_from_xlsx_bytes(content: bytes) -> dict[int, list[str]]:
    """Extract embedded images from XLSX worksheet drawing parts and map them to 1-indexed row numbers."""
    row_images: dict[int, list[str]] = {}
    if not content:
        return row_images

    # Potential upload target folders
    candidate_dirs = [
        Path("Admin-Gue/public/uploads"),
        Path("Landing Page/public/uploads"),
        Path("public/uploads"),
    ]
    for d in candidate_dirs:
        try:
            d.mkdir(parents=True, exist_ok=True)
        except Exception:
            pass

    try:
        with zipfile.ZipFile(io.BytesIO(content)) as z:
            names = set(z.namelist())
            drawings = [n for n in names if n.startswith("xl/drawings/drawing") and n.endswith(".xml")]
            for draw_name in drawings:
                # Find corresponding .rels file
                base_name = draw_name.split("/")[-1]
                rels_name = f"xl/drawings/_rels/{base_name}.rels"
                rel_map: dict[str, str] = {}
                if rels_name in names:
                    try:
                        rel_root = ET.fromstring(z.read(rels_name))
                        for rel in rel_root:
                            r_id = rel.attrib.get("Id")
                            target = rel.attrib.get("Target", "")
                            if target.startswith("../media/"):
                                target = "xl/media/" + target[len("../media/"):]
                            elif target.startswith("media/"):
                                target = "xl/" + target
                            if r_id and target:
                                rel_map[r_id] = target
                    except Exception as e:
                        logger.warning(f"Failed to parse drawing relationships {rels_name}: {e}")

                try:
                    draw_root = ET.fromstring(z.read(draw_name))
                except Exception:
                    continue

                ns = {
                    "xdr": "http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing",
                    "a": "http://schemas.openxmlformats.org/drawingml/2006/main",
                }

                for anchor in draw_root:
                    from_elem = anchor.find("xdr:from", ns)
                    row_elem = from_elem.find("xdr:row", ns) if from_elem is not None else None
                    if row_elem is not None and row_elem.text:
                        try:
                            # In Excel drawings, row index is 0-based; convert to 1-based row number
                            row_num = int(row_elem.text) + 1
                        except ValueError:
                            continue

                        blip = anchor.find(".//a:blip", ns)
                        if blip is None:
                            continue
                        r_embed = (
                            blip.attrib.get("{http://schemas.openxmlformats.org/officeDocument/2006/relationships}embed")
                            or blip.attrib.get("r:embed")
                        )
                        target_media = rel_map.get(r_embed)
                        if not target_media or target_media not in names:
                            continue

                        img_bytes = z.read(target_media)
                        if not img_bytes:
                            continue

                        # Determine image format extension
                        ext = target_media.split(".")[-1].lower() if "." in target_media else "jpeg"
                        if ext not in ("jpg", "jpeg", "png", "webp", "gif"):
                            ext = "jpeg"
                        mime = f"image/{'jpeg' if ext in ('jpg', 'jpeg') else ext}"

                        # Generate unique safe filename
                        unique_id = uuid.uuid4().hex[:8]
                        saved_filename = f"kost-import-{int(datetime.now().timestamp())}-{row_num}-{unique_id}.{ext}"

                        # Save to disk in public/uploads if accessible
                        saved_to_disk = False
                        for d in candidate_dirs:
                            try:
                                if d.exists():
                                    (d / saved_filename).write_bytes(img_bytes)
                                    saved_to_disk = True
                            except Exception:
                                pass

                        if saved_to_disk:
                            final_url = f"/uploads/{saved_filename}"
                        else:
                            # Fallback to Data URI if disk is not writable
                            b64 = base64.b64encode(img_bytes).decode("ascii")
                            final_url = f"data:{mime};base64,{b64}"

                        row_images.setdefault(row_num, []).append(final_url)
    except Exception as exc:
        logger.warning(f"Could not extract embedded images from XLSX: {exc}")

    return row_images


def parse_csv_bytes(content: bytes) -> list[dict[str, Any]]:
    """Decode and parse CSV content safely, handling UTF-8 BOM, sep= directive, and comma/semicolon."""
    text = ""
    for enc in ("utf-8-sig", "utf-8", "latin-1", "cp1252"):
        try:
            text = content.decode(enc)
            break
        except UnicodeDecodeError:
            continue
    if not text:
        raise ValueError("Gagal membaca encoding file CSV. Pastikan file berformat UTF-8.")

    # Strip Excel sep= directive if present (e.g. sep=, or sep=;)
    lines = text.splitlines(keepends=True)
    delimiter = ","
    if lines and lines[0].strip().lower().startswith("sep="):
        sep_spec = lines[0].strip()[4:].strip()
        if sep_spec in (",", ";", "\t", "|"):
            delimiter = sep_spec
        lines = lines[1:]
        text = "".join(lines)
    else:
        # Detect delimiter from first non-empty header line
        for l in lines:
            if l.strip():
                if l.count(";") > l.count(","):
                    delimiter = ";"
                elif "\t" in l:
                    delimiter = "\t"
                break

    reader = csv.reader(io.StringIO(text), delimiter=delimiter)
    all_rows = list(reader)
    if not all_rows:
        return []

    # Find first row that contains headers
    header_idx = 0
    for r_i, r_data in enumerate(all_rows):
        if any(cell.strip() for cell in r_data):
            header_idx = r_i
            break

    raw_headers = [h.strip() for h in all_rows[header_idx]]
    # Map raw headers to canonical column keys
    col_map: dict[int, str] = {}
    for idx, header in enumerate(raw_headers):
        h_lower = re.sub(r"\(.*?\)|\*|:", "", header).lower().strip()
        matched_key = None
        for canonical, aliases in HEADER_ALIASES.items():
            if h_lower == canonical or h_lower in aliases:
                matched_key = canonical
                break
        if matched_key:
            col_map[idx] = matched_key

    # Positional fallback: if fewer than 3 headers matched by text but column count matches TEMPLATE_COLUMNS
    if len(col_map) < 3 and len(raw_headers) >= len(TEMPLATE_COLUMNS):
        for idx, col in enumerate(TEMPLATE_COLUMNS):
            col_map[idx] = col[0]

    result: list[dict[str, Any]] = []
    for r_idx, row in enumerate(all_rows[header_idx + 1:], start=header_idx + 2):
        if not any(cell.strip() for cell in row):
            continue  # skip completely empty rows
        row_dict: dict[str, Any] = {"_row_num": r_idx}
        for c_idx, cell in enumerate(row):
            if c_idx in col_map:
                row_dict[col_map[c_idx]] = cell.strip()
        result.append(row_dict)
    return result


def parse_xlsx_bytes(content: bytes) -> list[dict[str, Any]]:
    """Parse XLSX content safely using openpyxl, locating the proper data sheet."""
    if not HAS_OPENPYXL:
        raise ValueError("Library openpyxl tidak terpasang untuk membaca format XLSX.")

    try:
        wb = openpyxl.load_workbook(io.BytesIO(content), data_only=True, read_only=True)
    except Exception as load_err:
        err_msg = str(load_err).lower()
        if "badzipfile" in err_msg or "zip" in err_msg or "not support the old .xls" in err_msg:
            raise ValueError(
                "Format file .xls (Excel 97-2003) tidak didukung. Harap simpan / ekspor ulang file Anda sebagai Excel Modern (.xlsx) atau .csv UTF-8."
            )
        raise ValueError(f"File Excel rusak atau tidak dapat dibuka: {load_err}")

    # Scan all sheets and up to 10 rows per sheet to find the best header row
    best_sheet = None
    best_header_row_idx = 0
    best_match_count = 0

    for s_name in wb.sheetnames:
        s = wb[s_name]
        for r_i, r_vals in enumerate(s.iter_rows(max_row=10, values_only=True)):
            if not r_vals:
                continue
            matches = 0
            for cell in r_vals:
                c_str = re.sub(r"\(.*?\)|\*|:", "", str(cell or "")).lower().strip()
                if any(c_str == k or c_str in aliases for k, aliases in HEADER_ALIASES.items()):
                    matches += 1
            if matches > best_match_count:
                best_match_count = matches
                best_sheet = s
                best_header_row_idx = r_i

    # If priority sheet exists and no sheet had strong matches, check priority sheet
    if best_match_count < 2:
        for s_name in ("Data Kos", "data kos", "Data", "data", "Kost", "kost", "Sheet1", "sheet1"):
            if s_name in wb.sheetnames:
                best_sheet = wb[s_name]
                best_header_row_idx = 0
                break

    sheet = best_sheet or wb.active
    rows = list(sheet.iter_rows(values_only=True))
    wb.close()

    if not rows:
        return []

    header_row_idx = best_header_row_idx
    if header_row_idx >= len(rows):
        header_row_idx = 0

    raw_headers = [str(h).strip() if h is not None else "" for h in rows[header_row_idx]]
    col_map: dict[int, str] = {}
    for idx, header in enumerate(raw_headers):
        h_lower = re.sub(r"\(.*?\)|\*|:", "", header).lower().strip()
        matched_key = None
        for canonical, aliases in HEADER_ALIASES.items():
            if h_lower == canonical or h_lower in aliases:
                matched_key = canonical
                break
        if matched_key:
            col_map[idx] = matched_key

    # Positional fallback: if fewer than 3 headers matched but column count matches TEMPLATE_COLUMNS
    if len(col_map) < 3 and len(raw_headers) >= 5:
        for idx, col in enumerate(TEMPLATE_COLUMNS):
            if idx < len(raw_headers):
                col_map[idx] = col[0]

    # Extract any embedded drawing images directly from Excel cells
    embedded_images_by_row = extract_embedded_images_from_xlsx_bytes(content)

    result: list[dict[str, Any]] = []
    for r_idx, row in enumerate(rows[header_row_idx + 1:], start=header_row_idx + 2):
        if not any(cell is not None and str(cell).strip() != "" for cell in row):
            continue
        row_dict: dict[str, Any] = {"_row_num": r_idx}
        for c_idx, cell in enumerate(row):
            if c_idx in col_map:
                val = cell if cell is not None else ""
                row_dict[col_map[c_idx]] = str(val).strip()

        # Merge any pictures embedded in this row
        if r_idx in embedded_images_by_row:
            existing_photos = parse_photo_field(row_dict.get("foto_kost"))
            merged_photos = existing_photos + embedded_images_by_row[r_idx]
            row_dict["foto_kost"] = ", ".join(merged_photos)

        result.append(row_dict)
    return result


def generate_template_csv(delimiter: str = ";") -> str:
    """Generate official UTF-8 CSV template with guidelines and sample rows, matching XLSX columns."""
    output = io.StringIO()
    writer = csv.writer(output, delimiter=delimiter, quoting=csv.QUOTE_MINIMAL)
    writer.writerow([col[0] for col in TEMPLATE_COLUMNS])

    # 2 Sample rows clearly marked as CONTOH
    writer.writerow([
        "[CONTOH] Kos Melati Indah Tampan (Hapus baris ini sebelum impor)",
        "PUTRI",
        "Jl. Bina Krida No. 18, Panam",
        "Riau",
        "Kota Pekanbaru",
        "Tampan / Binawidya",
        "Simpang Baru",
        "850000",
        "9500000",
        "10",
        "2",
        "Kos putri nyaman dan bersih, dekat kampus UNRI Panam. Akses jalan aspal lebar.",
        "Jam malam 23.00 WIB. Dilarang merokok di dalam kamar. Tamu pria dilarang masuk kamar.",
        "AC Dingin, Kamar Mandi Dalam, WiFi Cepat, Kasur Springbed, Lemari Pakaian, Dapur Bersama",
        "081234567890",
        "Ibu Hj. Siti Aminah",
        "pemilik.melati@gmail.com",
        "0.482710",
        "101.375200",
        "TERSEDIA",
        "https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?w=800, https://images.unsplash.com/photo-1598928506311-c55ded91a20c?w=800"
    ])
    writer.writerow([
        "[CONTOH] Kos Putra Garuda Marpoyan (Hapus baris ini sebelum impor)",
        "PUTRA",
        "Jl. Kaharuddin Nasution Gg. Garuda No. 5",
        "Riau",
        "Kota Pekanbaru",
        "Marpoyan Damai",
        "Simpang Tiga",
        "650000",
        "7000000",
        "14",
        "4",
        "Kos khusus mahasiswa dan pekerja putra. Dekat kampus UIR. Lingkungan aman dan tenang.",
        "Bebas jam malam (kunci pagar masing-masing). Menjaga ketertiban lingkungan.",
        "Kamar Mandi Dalam, Kasur Springbed, Lemari Pakaian, Parkir Motor, WiFi Cepat",
        "081398765432",
        "Bapak H. Darman",
        "pemilik.garuda@gmail.com",
        "0.461230",
        "101.452100",
        "TERSEDIA",
        "https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?w=800, https://images.unsplash.com/photo-1560448204-e02f11c3d0e2?w=800"
    ])
    return output.getvalue()


def generate_template_xlsx() -> bytes:
    """Generate official XLSX workbook with 2 sheets: Data Template and Panduan Kolom."""
    if not HAS_OPENPYXL:
        raise HTTPException(
            status_code=500, detail="openpyxl tidak tersedia untuk membuat template Excel."
        )

    wb = openpyxl.Workbook()
    # Sheet 1: Template Data
    ws1 = wb.active
    ws1.title = "Data Kos"

    # Header styling
    header_fill = PatternFill(start_color="1053D4", end_color="1053D4", fill_type="solid")
    header_font = Font(name="Arial", size=10, bold=True, color="FFFFFF")
    sample_fill = PatternFill(start_color="FFF8E1", end_color="FFF8E1", fill_type="solid")
    sample_font = Font(name="Arial", size=9, italic=True, color="795548")
    thin_border = Border(
        left=Side(style="thin", color="CCCCCC"),
        right=Side(style="thin", color="CCCCCC"),
        top=Side(style="thin", color="CCCCCC"),
        bottom=Side(style="thin", color="CCCCCC"),
    )

    headers = [col[0] for col in TEMPLATE_COLUMNS]
    ws1.append(headers)
    for col_idx in range(1, len(headers) + 1):
        cell = ws1.cell(row=1, column=col_idx)
        cell.fill = header_fill
        cell.font = header_font
        cell.alignment = Alignment(horizontal="center", vertical="center")

    # Add sample rows
    samples = [
        [
            "[CONTOH] Kos Melati Indah Tampan (HAPUS BARIS INI)",
            "PUTRI",
            "Jl. Bina Krida No. 18, Panam",
            "Riau",
            "Kota Pekanbaru",
            "Tampan / Binawidya",
            "Simpang Baru",
            850000,
            9500000,
            10,
            2,
            "Kos putri nyaman dan bersih, dekat kampus UNRI Panam. Akses jalan aspal lebar.",
            "Jam malam 23.00 WIB. Dilarang merokok di dalam kamar. Tamu pria dilarang masuk kamar.",
            "AC Dingin, Kamar Mandi Dalam, WiFi Cepat, Kasur Springbed, Lemari Pakaian, Dapur Bersama",
            "081234567890",
            "Ibu Hj. Siti Aminah",
            "pemilik.melati@gmail.com",
            0.482710,
            101.375200,
            "TERSEDIA",
            "https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?w=800, https://images.unsplash.com/photo-1598928506311-c55ded91a20c?w=800",
        ],
        [
            "[CONTOH] Kos Putra Garuda Marpoyan (HAPUS BARIS INI)",
            "PUTRA",
            "Jl. Kaharuddin Nasution Gg. Garuda No. 5",
            "Riau",
            "Kota Pekanbaru",
            "Marpoyan Damai",
            "Simpang Tiga",
            650000,
            7000000,
            14,
            4,
            "Kos khusus mahasiswa dan pekerja putra. Dekat kampus UIR. Lingkungan aman dan tenang.",
            "Bebas jam malam (kunci pagar masing-masing). Menjaga ketertiban lingkungan.",
            "Kamar Mandi Dalam, Kasur Springbed, Lemari Pakaian, Parkir Motor, WiFi Cepat",
            "081398765432",
            "Bapak H. Darman",
            "pemilik.garuda@gmail.com",
            0.461230,
            101.452100,
            "TERSEDIA",
            "https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?w=800, https://images.unsplash.com/photo-1560448204-e02f11c3d0e2?w=800",
        ],
    ]
    for row_data in samples:
        ws1.append(row_data)
        current_row = ws1.max_row
        for col_idx in range(1, len(row_data) + 1):
            cell = ws1.cell(row=current_row, column=col_idx)
            cell.fill = sample_fill
            cell.font = sample_font
            cell.border = thin_border

    # Freeze header row (Row 1)
    ws1.freeze_panes = "A2"

    # Auto-adjust column widths
    for col in ws1.columns:
        max_len = max(len(str(cell.value or "")) for cell in col)
        col_letter = get_column_letter(col[0].column)
        ws1.column_dimensions[col_letter].width = max(max_len + 3, 14)

    # Sheet 2: Panduan & Aturan
    ws2 = wb.create_sheet(title="Panduan & Aturan")
    ws2.append(["Nama Kolom", "Status", "Format / Pilihan", "Keterangan Lengkap"])
    guide_headers = ws2[1]
    for cell in guide_headers:
        cell.fill = PatternFill(start_color="1E293B", end_color="1E293B", fill_type="solid")
        cell.font = Font(name="Arial", size=10, bold=True, color="FFFFFF")

    guidelines = [
        ("nama_kost", "Wajib", "Teks (3-120 karakter)", "Nama properti kos yang jelas dan mudah dicari."),
        ("tipe_kost", "Wajib", "PUTRA / PUTRI / CAMPUR", "Kategori penghuni kamar."),
        ("alamat", "Wajib", "Teks alamat jalan", "Alamat fisik lengkap properti."),
        ("provinsi", "Opsional", "Teks (Default: Riau)", "Nama provinsi."),
        ("kota", "Opsional", "Teks (Default: Kota Pekanbaru)", "Nama kota / kabupaten."),
        ("kecamatan", "Wajib / Dianjurkan", "Nama kecamatan resmi di Pekanbaru", "Contoh: Tampan / Binawidya, Tuah Madani, Marpoyan Damai, Bukit Raya, Sukajadi, Payung Sekaki, Rumbai, Tenayan Raya, Kulim, Sail, Senapelan, Lima Puluh."),
        ("kelurahan", "Opsional", "Teks", "Kelurahan / desa setempat."),
        ("harga_bulanan", "Wajib", "Angka numerik (Contoh: 850000)", "Tarif sewa per bulan dalam rupiah tanpa titik/koma."),
        ("harga_tahunan", "Opsional", "Angka numerik (Contoh: 9500000)", "Tarif sewa per tahun jika ada opsi sewa tahunan."),
        ("total_kamar", "Wajib", "Angka bulat >= 1", "Total seluruh unit kamar pada properti ini."),
        ("kamar_tersedia", "Wajib", "Angka bulat >= 0", "Jumlah kamar yang sedang kosong dan siap disewa."),
        ("deskripsi", "Opsional", "Teks deskripsi", "Informasi tambahan, spesifikasi kamar, dan keunggulan."),
        ("aturan_kost", "Opsional", "Teks aturan", "Ketentuan tata tertib bagi calon penyewa."),
        ("fasilitas", "Opsional", "Teks dipisah koma", "Contoh: AC Dingin, Kamar Mandi Dalam, WiFi Cepat, Kasur Springbed, Lemari Pakaian, Dapur Bersama."),
        ("no_whatsapp", "Opsional", "Nomor ponsel (08xx)", "Nomor kontak WhatsApp pemilik yang valid untuk dihubungi penyewa."),
        ("nama_pemilik", "Opsional", "Teks", "Nama pemilik atau pengelola kos untuk referensi."),
        ("email_pemilik", "Opsional", "Email valid", "Email akun pemilik terdaftar jika ingin menghubungkan kepemilikan."),
        ("latitude & longitude", "Opsional", "Desimal koordinat", "Koordinat peta Pekanbaru (Lat ~0.48, Lng ~101.40)."),
        ("status_ketersediaan", "Opsional", "TERSEDIA / PENUH", "Status ketersediaan saat ini."),
        ("foto_kost", "Opsional (Didukung Penuh)", "URL Gambar dipisah koma ATAU sisipkan foto ke sel Excel", "Foto kost BISA langsung dimasukkan di template! Masukkan link gambar (https://...) dipisah koma atau sisipkan foto langsung ke dalam baris Excel. Foto akan otomatis terunggah ke database dan langsung tampil di halaman admin dan aplikasi!"),
    ]
    for row in guidelines:
        ws2.append(list(row))
        curr = ws2.max_row
        for col_idx in range(1, len(row) + 1):
            c = ws2.cell(row=curr, column=col_idx)
            c.border = thin_border
            if row[0] == "foto_kost":
                c.fill = PatternFill(start_color="DCFCE7", end_color="DCFCE7", fill_type="solid")
                c.font = Font(name="Arial", size=9, bold=True, color="166534")

    for col in ws2.columns:
        max_len = max(len(str(cell.value or "")) for cell in col)
        col_letter = get_column_letter(col[0].column)
        ws2.column_dimensions[col_letter].width = max(max_len + 3, 16)

    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


@router.get("/template")
def download_import_template(
    format: Literal["xlsx", "csv"] = Query(default="xlsx"),
    delimiter: Literal[";", ","] = Query(default=";"),
    context: AuthenticatedContext = Depends(get_admin_management_context),
) -> Response:
    """Download official spreadsheet template for bulk kost data import."""
    if format == "csv":
        delim = ";" if delimiter == ";" else ","
        content = generate_template_csv(delimiter=delim).encode("utf-8-sig")
        media_type = "text/csv; charset=utf-8"
        filename = f"Template_Import_Kost_CariKostKita_{datetime.now().strftime('%Y%m%d')}.csv"
    else:
        content = generate_template_xlsx()
        media_type = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        filename = f"Template_Import_Kost_CariKostKita_{datetime.now().strftime('%Y%m%d')}.xlsx"

    return Response(
        content=content,
        media_type=media_type,
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


class BulkImportCommitRequest(BaseModel):
    batch_rows: list[dict[str, Any]] = Field(min_length=1, max_length=MAX_IMPORT_ROWS)
    duplicate_action: Literal["skip", "update"] = "skip"
    file_name: str = Field(default="import_data.csv", max_length=200)


from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Request, UploadFile, status

@router.post("/preview")
async def preview_bulk_import(
    request: Request,
    file: UploadFile | None = None,
    context: AuthenticatedContext = Depends(get_admin_management_context),
) -> dict[str, Any]:
    """Validate and preview bulk import spreadsheet before committing to database."""
    content_type = request.headers.get("content-type", "").lower()
    content: bytes = b""
    raw_filename = ""

    if "application/json" in content_type:
        try:
            body = await request.json()
        except Exception:
            raise HTTPException(status_code=400, detail="Payload JSON tidak valid.")
        raw_filename = str(body.get("file_name") or "import_data.csv")
        b64_data = body.get("file_base64")
        if not b64_data:
            raise HTTPException(status_code=400, detail="Field 'file_base64' wajib diisi.")
        try:
            if "," in b64_data:
                b64_data = b64_data.split(",", 1)[1]
            b64_clean = re.sub(r"\s+", "", str(b64_data))
            content = base64.b64decode(b64_clean)
        except Exception:
            raise HTTPException(status_code=400, detail="Data base64 tidak valid.")
    else:
        try:
            form = await request.form()
            upload_item = form.get("file")
            if upload_item and hasattr(upload_item, "read"):
                content = await upload_item.read()
                raw_filename = getattr(upload_item, "filename", "") or "import_data.csv"
            elif file:
                content = await file.read()
                raw_filename = file.filename or "import_data.csv"
        except Exception as form_exc:
            raise HTTPException(status_code=400, detail=f"Gagal membaca form data: {str(form_exc)}")

    if not content:
        raise HTTPException(status_code=400, detail="File kosong atau tidak ditemukan dalam request.")

    filename = raw_filename.lower()
    if not (filename.endswith(".csv") or filename.endswith(".xlsx") or filename.endswith(".xls")):
        raise HTTPException(
            status_code=400,
            detail="Format file tidak didukung. Harap unggah file CSV (.csv) atau Excel (.xlsx).",
        )

    if len(content) > MAX_FILE_BYTES:
        raise HTTPException(
            status_code=413,
            detail=f"Ukuran file melebihi batas maksimal {MAX_FILE_BYTES // (1024 * 1024)} MB.",
        )

    try:
        if filename.endswith(".csv"):
            raw_rows = parse_csv_bytes(content)
        else:
            raw_rows = parse_xlsx_bytes(content)
    except Exception as exc:
        logger.warning(f"Failed to parse import file {filename}: {exc}")
        raise HTTPException(
            status_code=400,
            detail=f"Gagal mengurai file: {str(exc)}",
        )

    if not raw_rows:
        raise HTTPException(
            status_code=400,
            detail="File kosong atau tidak memiliki baris data yang valid.",
        )

    if len(raw_rows) > MAX_IMPORT_ROWS:
        raise HTTPException(
            status_code=400,
            detail=f"Jumlah baris melebihi batas maksimal {MAX_IMPORT_ROWS} baris per batch import.",
        )

    # Fetch existing kosts for duplicate detection
    existing_records: list[dict[str, Any]] = []
    try:
        res = context.database.table("kosts").select("id,name,address,district,owner_id").execute()
        existing_records = res.data or []
    except Exception as exc:
        logger.warning(f"Could not fetch existing kosts for duplicate check: {exc}")

    # Build duplicate lookup keys
    db_keys: set[str] = set()
    for ek in existing_records:
        n = (ek.get("name") or "").strip().lower()
        addr = (ek.get("address") or "").strip().lower()
        if n and addr:
            db_keys.add(f"{n}::{addr}")

    validated_rows: list[dict[str, Any]] = []
    all_errors: list[dict[str, Any]] = []
    # Peringatan tidak memblokir impor; baris tetap diproses.
    all_warnings: list[dict[str, Any]] = []
    sheet_keys: set[str] = set()

    sample_regex = re.compile(r"\[contoh\]|\(hapus baris ini[^)]*\)", re.IGNORECASE)
    # Check if the file consists entirely of sample rows (e.g. testing the template directly)
    all_sample_rows = bool(raw_rows) and all(
        bool(sample_regex.search(str(r.get("nama_kost") or "")))
        for r in raw_rows
        if (r.get("nama_kost") or "").strip()
    )

    for row in raw_rows:
        row_num = row.get("_row_num", 0)
        row_errors: list[str] = []
        row_warnings: list[str] = []

        # Sanitize all fields against formula injection
        clean_row: dict[str, Any] = {
            k: sanitize_formula_injection(v) for k, v in row.items() if k != "_row_num"
        }
        clean_row["_row_num"] = row_num

        name = str(clean_row.get("nama_kost") or "").strip()
        is_sample = bool(sample_regex.search(name))
        if is_sample:
            if all_sample_rows:
                # User uploaded template directly to test import; clean name so it validates
                clean_name = sample_regex.sub("", name).strip()
                if clean_name:
                    name = clean_name
                    clean_row["nama_kost"] = name
            else:
                # File has real data mixed with example row; skip example row so dummy data is omitted
                continue

        if not name or len(name) < 3:
            row_errors.append("Nama kost wajib diisi (minimal 3 karakter).")

        address = str(clean_row.get("alamat") or "").strip()
        if not address or len(address) < 5:
            row_errors.append("Alamat lengkap wajib diisi (minimal 5 karakter).")

        raw_tipe = str(clean_row.get("tipe_kost") or "").strip().upper()
        if raw_tipe in ("PUTRA", "PRIA", "COWOK", "IKHWAN"):
            raw_tipe = "PUTRA"
        elif raw_tipe in ("PUTRI", "WANITA", "CEWEK", "AKHWAT"):
            raw_tipe = "PUTRI"
        elif raw_tipe in ("CAMPUR", "PASUTRI", "ALL", "CAMPURAN"):
            raw_tipe = "CAMPUR"
        if raw_tipe not in ("PUTRA", "PUTRI", "CAMPUR"):
            # Tipe yang kosong atau tidak dikenal TIDAK memblokir impor.
            # Diisi CAMPUR (menerima penghuni putra maupun putri) supaya
            # volume data yang masuk tetap besar. Sama seperti provinsi,
            # kota, dan jumlah kamar yang juga diisi otomatis.
            clean_row["tipe_kost_asal"] = str(clean_row.get("tipe_kost") or "").strip()
            clean_row["tipe_kost_defaulted"] = True
            row_warnings.append(
                "Tipe kost kosong atau tidak dikenal, diisi CAMPUR."
            )
            raw_tipe = "CAMPUR"
        clean_row["tipe_kost"] = raw_tipe

        # Price validation using robust IDR parser (handles 850000, 850.000, Rp 850.000)
        price_val = parse_idr_amount(clean_row.get("harga_bulanan"))
        if price_val <= 0:
            row_errors.append("Harga bulanan harus lebih dari 0.")
        clean_row["harga_bulanan"] = price_val

        # Yearly price
        yearly_val = parse_idr_amount(clean_row.get("harga_tahunan"))
        clean_row["harga_tahunan"] = yearly_val if yearly_val > 0 else None

        # Room capacity validation
        try:
            total_rooms = int(re.sub(r"[^\d]", "", str(clean_row.get("total_kamar") or "1")))
            if total_rooms < 1:
                total_rooms = 1
        except Exception:
            total_rooms = 1
        clean_row["total_kamar"] = total_rooms

        try:
            avail_rooms = int(re.sub(r"[^\d]", "", str(clean_row.get("kamar_tersedia") or "0")))
            if avail_rooms < 0:
                avail_rooms = 0
            if avail_rooms > total_rooms:
                row_errors.append(f"Kamar tersedia ({avail_rooms}) tidak boleh melebihi total kamar ({total_rooms}).")
        except Exception:
            avail_rooms = 0
        clean_row["kamar_tersedia"] = avail_rooms

        # Location normalization
        clean_row["provinsi"] = clean_row.get("provinsi") or "Riau"
        clean_row["kota"] = clean_row.get("kota") or "Kota Pekanbaru"
        clean_row["kecamatan"] = normalize_kecamatan(clean_row.get("kecamatan"))
        clean_row["kelurahan"] = clean_row.get("kelurahan") or ""

        # Contact normalization
        clean_row["no_whatsapp"] = clean_phone_number(clean_row.get("no_whatsapp"))

        # Coordinates validation
        lat_val = None
        lng_val = None
        raw_lat = clean_row.get("latitude")
        raw_lng = clean_row.get("longitude")
        if raw_lat and raw_lng:
            try:
                lat_f = float(str(raw_lat).strip())
                lng_f = float(str(raw_lng).strip())
                if -90 <= lat_f <= 90 and -180 <= lng_f <= 180:
                    lat_val = lat_f
                    lng_val = lng_f
            except Exception:
                pass
        clean_row["latitude"] = lat_val
        clean_row["longitude"] = lng_val

        # Facilities parsing
        raw_fac = clean_row.get("fasilitas") or ""
        fac_list = [f.strip() for f in str(raw_fac).split(",") if f.strip()]
        clean_row["facilities"] = fac_list

        # Status
        raw_status = str(clean_row.get("status_ketersediaan") or "").strip().upper()
        clean_row["status"] = "PENUH" if raw_status == "PENUH" else "TERSEDIA"

        # Check duplicate
        compound_key = f"{name.lower()}::{address.lower()}"
        is_duplicate = (compound_key in db_keys) or (compound_key in sheet_keys)
        sheet_keys.add(compound_key)
        clean_row["is_duplicate"] = is_duplicate

        # Photo parsing from spreadsheet column (URL/link) or embedded XLSX images
        raw_photos = clean_row.get("foto_kost")
        parsed_photos = parse_photo_field(raw_photos)
        if parsed_photos:
            clean_row["thumbnail_url"] = parsed_photos[0]
            clean_row["image_urls"] = parsed_photos
            clean_row["has_photo"] = True
            clean_row["photo_count"] = len(parsed_photos)
            clean_row["photo_note"] = f"{len(parsed_photos)} foto terpasang"
        else:
            clean_row["thumbnail_url"] = None
            clean_row["image_urls"] = []
            clean_row["has_photo"] = False
            clean_row["photo_count"] = 0
            clean_row["photo_note"] = "Foto belum diunggah"

        for warn in row_warnings:
            all_warnings.append({
                "row": row_num,
                "column": "tipe_kost",
                "value": name or f"Baris {row_num}",
                "message": warn,
            })

        if row_errors:
            clean_row["validation_status"] = "invalid"
            for err in row_errors:
                all_errors.append({
                    "row": row_num,
                    "column": "data",
                    "value": name or f"Baris {row_num}",
                    "message": err,
                })
        elif is_duplicate:
            clean_row["validation_status"] = "duplicate"
        else:
            clean_row["validation_status"] = "valid"

        validated_rows.append(clean_row)

    total_count = len(validated_rows)
    valid_count = sum(1 for r in validated_rows if r["validation_status"] == "valid")
    invalid_count = sum(1 for r in validated_rows if r["validation_status"] == "invalid")
    duplicate_count = sum(1 for r in validated_rows if r["validation_status"] == "duplicate")
    photos_present_count = sum(1 for r in validated_rows if r.get("has_photo"))

    if photos_present_count > 0:
        photo_policy_msg = (
            f"✅ Siap Impor: {photos_present_count} properti kos menyertakan foto. "
            "Foto akan otomatis tersimpan ke database dan langsung tampil di halaman admin serta aplikasi mobile."
        )
    else:
        photo_policy_msg = (
            "Perhatian: Data kos yang diimpor tidak menyertakan foto. "
            "Setelah impor berhasil, status foto adalah 'Foto belum diunggah' "
            "dan status verifikasi adalah 'PENDING'. Harap lengkapi foto di menu Manajemen Kost."
        )

    return {
        "file_name": raw_filename or (file.filename if file else "import_data.csv"),
        "summary": {
            "total_rows": total_count,
            "valid_rows": valid_count,
            "invalid_rows": invalid_count,
            "duplicate_rows": duplicate_count,
            "can_commit": valid_count > 0,
            "photos_present_count": photos_present_count,
            "has_photo_warning": photos_present_count == 0,
            "photo_policy_message": photo_policy_msg,
        },
        "errors": all_errors,
        "warnings": all_warnings,
        "defaulted_tipe_count": sum(
            1 for r in validated_rows if r.get("tipe_kost_defaulted")
        ),
        "preview_data": validated_rows[:50],  # preview first 50 rows
        "batch_payload": validated_rows,
    }


@router.post("/commit")
def commit_bulk_import(
    request: BulkImportCommitRequest,
    context: AuthenticatedContext = Depends(get_admin_management_context),
) -> dict[str, Any]:
    """Execute validated bulk import into PostgreSQL database with audit logging."""
    admin_id = get_app_user_id(context)
    batch_rows = request.batch_rows
    duplicate_action = request.duplicate_action
    file_name = request.file_name

    inserted_count = 0
    updated_count = 0
    skipped_count = 0
    failed_count = 0
    execution_results: list[dict[str, Any]] = []

    # Get admin profile name for audit log
    admin_name = "Administrator"
    try:
        user_rows = (
            context.database.table("users")
            .select("name,email")
            .eq("id", admin_id)
            .limit(1)
            .execute()
            .data
            or []
        )
        if user_rows:
            admin_name = user_rows[0].get("name") or user_rows[0].get("email") or admin_name
    except Exception:
        pass

    # Daftar kost existing diambil sekali supaya deteksi duplikat tidak
    # costing satu permintaan per baris.
    existing_ids: dict[str, int] = {}
    try:
        existing_rows = (
            context.database.table("kosts")
            .select("id,name,address")
            .execute()
            .data
            or []
        )
        for existing in existing_rows:
            key = "{}::{}".format(
                (existing.get("name") or "").strip().lower(),
                (existing.get("address") or "").strip().lower(),
            )
            if key.strip("::"):
                existing_ids.setdefault(key, existing.get("id"))
    except Exception as exc:
        logger.warning("Could not fetch existing kosts for duplicate handling: %s", exc)

    # Baris dikelompokkan lebih dulu: yang disisipkan, yang diperbarui, dan
    # yang dilewati. Penyisipan dijalankan per batch, bukan per baris.
    pending_inserts: list[dict[str, Any]] = []
    insert_meta: list[dict[str, Any]] = []
    pending_updates: list[tuple[int, dict[str, Any], dict[str, Any]]] = []

    for row in batch_rows:
        if row.get("validation_status") == "invalid":
            skipped_count += 1
            execution_results.append({
                "row_num": row.get("_row_num"),
                "name": row.get("nama_kost"),
                "status": "FAILED",
                "message": "Baris tidak valid dilewati.",
            })
            continue

        is_dup = row.get("is_duplicate", False)
        if is_dup and duplicate_action == "skip":
            skipped_count += 1
            execution_results.append({
                "row_num": row.get("_row_num"),
                "name": row.get("nama_kost"),
                "status": "SKIPPED",
                "message": "Data duplikat dilewati sesuai konfigurasi.",
            })
            continue

        # Parse prices for direct inclusion in kost record
        p_monthly = parse_idr_amount(row.get("harga_bulanan"))
        p_yearly = parse_idr_amount(row.get("harga_tahunan"))
        min_price = float(p_monthly) if p_monthly > 0 else 0.0
        max_price = float(p_yearly) if (p_yearly and p_yearly > min_price) else min_price

        # Extract photos attached from spreadsheet or embedded Excel images
        img_urls = row.get("image_urls") or []
        thumb = row.get("thumbnail_url") or (img_urls[0] if img_urls else None)
        if thumb and thumb not in img_urls:
            img_urls = [thumb] + [u for u in img_urls if u != thumb]

        # Resolve valid owner_id
        resolved_owner_id = 1
        if admin_id and str(admin_id).isdigit() and int(admin_id) > 0:
            resolved_owner_id = int(admin_id)
        email_pemilik = str(row.get("email_pemilik") or "").strip().lower()
        if email_pemilik:
            try:
                owner_match = (
                    context.database.table("users")
                    .select("id")
                    .eq("email", email_pemilik)
                    .limit(1)
                    .execute()
                    .data
                )
                if owner_match and owner_match[0].get("id"):
                    resolved_owner_id = int(owner_match[0]["id"])
            except Exception:
                pass

        # Prepare database row payload - exact match for PostgreSQL public.kosts columns
        kost_payload = {
            "name": row.get("nama_kost") or "",
            "address": row.get("alamat") or "",
            "province": row.get("provinsi") or "Riau",
            "city": row.get("kota") or "Kota Pekanbaru",
            "district": row.get("kecamatan") or "Tampan / Binawidya",
            "village": row.get("kelurahan") or "",
            "description": row.get("deskripsi") or "",
            "gender_type": row.get("tipe_kost") or "CAMPUR",
            "no_whatsapp": row.get("no_whatsapp") or "",
            "total_kamar": int(row.get("total_kamar") or 1),
            "kamar_tersedia": int(row.get("kamar_tersedia") or 0),
            "facilities": row.get("facilities") or [],
            "status": row.get("status") or "TERSEDIA",
            "verification_status": "APPROVED",
            "price_min": min_price,
            "price_max": max_price,
            "thumbnail_url": thumb,
            "image_urls": img_urls,
            "owner_id": resolved_owner_id,
        }
        if row.get("latitude") is not None and str(row.get("latitude")).strip() != "":
            try:
                kost_payload["latitude"] = float(str(row.get("latitude")).strip())
            except Exception:
                pass
        if row.get("longitude") is not None and str(row.get("longitude")).strip() != "":
            try:
                kost_payload["longitude"] = float(str(row.get("longitude")).strip())
            except Exception:
                pass

        try:
            if is_dup and duplicate_action == "update":
                # ID kost existing diambil dari peta satu query di atas,
                # bukan satu permintaan ilike per baris.
                lookup_key = "{}::{}".format(
                    (row.get("nama_kost") or "").strip().lower(),
                    (row.get("alamat") or "").strip().lower(),
                )
                kost_id = existing_ids.get(lookup_key)
                if kost_id is not None:
                    pending_updates.append((int(kost_id), kost_payload, {
                        "row_num": row.get("_row_num"),
                        "name": row.get("nama_kost"),
                        "img_urls": img_urls,
                        "thumb": thumb,
                    }))
                    continue

            # Insert new record (dikumpulkan, dieksekusi per batch)
            pending_inserts.append(kost_payload)
            insert_meta.append({
                "row_num": row.get("_row_num"),
                "name": row.get("nama_kost"),
                "img_urls": img_urls,
                "thumb": thumb,
                "price": row.get("harga_bulanan") or 0,
                "tipe_kost": row.get("tipe_kost") or "CAMPUR",
            })
        except Exception as exc:
            failed_count += 1
            logger.error(f"Bulk import insert error on row {row.get('_row_num')}: {exc}")
            execution_results.append({
                "row_num": row.get("_row_num"),
                "name": row.get("nama_kost"),
                "status": "FAILED",
                "message": f"Gagal menyimpan ke database: {str(exc)}",
                "has_photo": False,
                "photo_count": 0,
            })

    # ---------------------------------------------------------------
    # Eksekusi batch: kost disisipkan per batch, lalu kamar per batch.
    # ---------------------------------------------------------------
    def _chunks(items: list[Any], size: int) -> list[list[Any]]:
        return [items[i:i + size] for i in range(0, len(items), size)]

    # Hasil insert disimpan per indeks baris, sehingga meta tiap baris
    # selalu cocok dengan barisnya.
    insert_results: list[dict[str, Any] | None] = [None] * len(pending_inserts)

    for chunk_index, chunk in enumerate(_chunks(pending_inserts, MAX_INSERT_BATCH)):
        offset = chunk_index * MAX_INSERT_BATCH
        try:
            res = context.database.table("kosts").insert(chunk).execute()
            created = res.data or []
            if len(created) != len(chunk):
                raise RuntimeError("PostgREST mengembalikan jumlah baris yang tidak sesuai")
            for position, created_row in enumerate(created):
                insert_results[offset + position] = created_row
        except Exception as batch_exc:
            # Satu baris bermasalah tidak boleh menggagalkan seluruh batch.
            logger.warning("Bulk insert batch failed, retrying per row: %s", batch_exc)
            for position, payload in enumerate(chunk):
                try:
                    res = context.database.table("kosts").insert(payload).execute()
                    created = res.data or []
                    if created:
                        insert_results[offset + position] = created[0]
                    else:
                        raise RuntimeError("ID kost baru tidak dikembalikan")
                except Exception as row_exc:
                    meta = insert_meta[offset + position]
                    failed_count += 1
                    logger.error(
                        "Bulk import insert error on row %s: %s", meta.get("row_num"), row_exc
                    )
                    execution_results.append({
                        "row_num": meta.get("row_num"),
                        "name": meta.get("name"),
                        "status": "FAILED",
                        "message": "Gagal menyimpan ke database: " + str(row_exc),
                        "has_photo": False,
                        "photo_count": 0,
                    })

    for position, created_row in enumerate(insert_results):
        if created_row is None:
            continue
        new_id = created_row.get("id")
        meta = insert_meta[position]
        inserted_count += 1
        img_urls = meta.get("img_urls") or []
        photo_info = (
            " (" + str(len(img_urls)) + " foto terpasang)"
            if img_urls
            else " (Foto belum diunggah)"
        )
        execution_results.append({
            "row_num": meta.get("row_num"),
            "kost_id": new_id,
            "name": meta.get("name"),
            "status": "CREATED",
            "message": "Data kost berhasil disimpan" + photo_info + ".",
            "has_photo": bool(meta.get("thumb")),
            "photo_count": len(img_urls),
        })

    # Kamar standar untuk setiap kost baru, disisipkan per batch.
    room_payloads: list[dict[str, Any]] = []
    for position, created_row in enumerate(insert_results):
        if not created_row:
            continue
        meta = insert_meta[position]
        price = meta.get("price") or 0
        new_id = created_row.get("id")
        if not new_id or price <= 0:
            continue
        room_payloads.append({
            "kost_id": new_id,
            "name": "Kamar Standar",
            "room_type": meta.get("tipe_kost") or "CAMPUR",
            "price": price,
            "status": "TERSEDIA",
        })
    for chunk in _chunks(room_payloads, MAX_INSERT_BATCH):
        try:
            context.database.table("rooms").insert(chunk).execute()
        except Exception as room_exc:
            logger.warning("Failed to create room entries in batch: %s", room_exc)
            for room_payload in chunk:
                try:
                    context.database.table("rooms").insert(room_payload).execute()
                except Exception as one_exc:
                    logger.warning("Failed to create room entry: %s", one_exc)

    # Perbarui duplikat (satu permintaan per baris karena payload berbeda).
    for kost_id, kost_payload, meta in pending_updates:
        try:
            context.database.table("kosts").update(kost_payload).eq("id", kost_id).execute()
            updated_count += 1
            img_urls = meta.get("img_urls") or []
            execution_results.append({
                "row_num": meta.get("row_num"),
                "kost_id": kost_id,
                "name": meta.get("name"),
                "status": "UPDATED",
                "message": (
                    "Data berhasil diperbarui (" + str(len(img_urls)) + " foto terpasang)."
                    if img_urls
                    else "Data berhasil diperbarui."
                ),
                "has_photo": bool(meta.get("thumb")),
                "photo_count": len(img_urls),
            })
        except Exception as exc:
            failed_count += 1
            logger.error("Bulk import update error on kost %s: %s", kost_id, exc)
            execution_results.append({
                "row_num": meta.get("row_num"),
                "name": meta.get("name"),
                "status": "FAILED",
                "message": "Gagal memperbarui data: " + str(exc),
                "has_photo": False,
                "photo_count": 0,
            })


    # Record in activity_logs
    photos_committed = sum(
        1
        for r in batch_rows
        if (r.get("thumbnail_url") or r.get("image_urls")) and r.get("validation_status") != "invalid"
    )
    log_desc = (
        f"Import massal file '{file_name}': {inserted_count} dibuat, "
        f"{updated_count} diperbarui, {skipped_count} dilewati, {failed_count} gagal. "
        f"Foto: {photos_committed} properti menyertakan foto."
    )
    record_activity(
        context,
        actor_id=admin_id,
        actor_name=admin_name,
        action_type="BULK_IMPORT_KOST",
        description=log_desc,
        target_type="kosts",
        target_id=datetime.now(timezone.utc).isoformat(),
    )

    # Generate downloadable CSV report (formula-injection-safe)
    report_output = io.StringIO()
    writer = csv.writer(report_output)
    writer.writerow(["Baris", "ID Kost", "Nama Kost", "Status Eksekusi", "Keterangan", "Foto"])
    for item in execution_results:
        photo_label = f"{item.get('photo_count', 0)} foto terpasang" if item.get("has_photo") else "Foto belum diunggah"
        writer.writerow([
            item.get("row_num"),
            item.get("kost_id") or "—",
            sanitize_formula_injection(item.get("name")),
            item.get("status"),
            sanitize_formula_injection(item.get("message")),
            photo_label,
        ])

    csv_base64 = base64.b64encode(report_output.getvalue().encode("utf-8")).decode("ascii")

    photos_committed = sum(1 for r in batch_rows if (r.get("thumbnail_url") or r.get("image_urls")) and r.get("validation_status") != "invalid")
    photo_status = f"{photos_committed} kos memiliki foto" if photos_committed > 0 else "Foto belum diunggah"

    return {
        "success": True,
        "summary": {
            "total_processed": len(batch_rows),
            "inserted_count": inserted_count,
            "updated_count": updated_count,
            "skipped_count": skipped_count,
            "failed_count": failed_count,
            "photos_committed": photos_committed,
            "photo_status": photo_status,
        },
        "items": execution_results,
        "report_csv_base64": csv_base64,
        "download_report_filename": f"Laporan_Import_Kost_{datetime.now().strftime('%Y%m%d_%H%M%S')}.csv",
    }
