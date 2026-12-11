'use client';

import React, { useEffect, useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';

interface SignatureCanvasProps {
  onChange: (dataUrl: string) => void;
  signerNameHint?: string;
}

export function SignatureCanvas({ onChange, signerNameHint = '' }: SignatureCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const [hasStroke, setHasStroke] = useState(false);
  const [typedSignature, setTypedSignature] = useState('');

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#FCFAF5';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#261B19';
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
  }, []);

  const getPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    canvas.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    const { x, y } = getPoint(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const { x, y } = getPoint(e);
    ctx.lineTo(x, y);
    ctx.stroke();
    if (!hasStroke) setHasStroke(true);
  };

  const handlePointerUp = () => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    const canvas = canvasRef.current;
    if (canvas && hasStroke) {
      setTypedSignature('');
      onChange(canvas.toDataURL('image/png'));
    }
  };

  const handleClear = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (canvas && ctx) {
      ctx.fillStyle = '#FCFAF5';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    setHasStroke(false);
    setTypedSignature('');
    onChange('');
  };

  const handleTypedChange = (val: string) => {
    setTypedSignature(val);
    if (hasStroke) {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (canvas && ctx) {
        ctx.fillStyle = '#FCFAF5';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
      setHasStroke(false);
    }
    const trimmed = val.trim();
    onChange(trimmed.length >= 2 ? `SIGNED:${trimmed}` : '');
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <label className="text-xs font-bold text-[#261B19]">
          Kanvas Tanda Tangan Digital
        </label>
        <button
          type="button"
          onClick={handleClear}
          className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#D8CEBF] bg-white px-2.5 py-1 text-xs font-bold text-[#5C4E4B] hover:border-[#790F13] hover:text-[#790F13] transition"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Bersihkan TTD
        </button>
      </div>

      <canvas
        ref={canvasRef}
        width={560}
        height={170}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        style={{ touchAction: 'none' }}
        aria-label="Kanvas tanda tangan digital"
        className="w-full h-36 rounded-xl border-2 border-dashed border-[#D8CEBF] bg-[#FCFAF5] cursor-crosshair"
      />

      <div>
        <label htmlFor="typed-signature-input" className="block text-[11px] font-bold text-[#5C4E4B] mb-1">
          Atau ketik nama lengkap sebagai tanda tangan tersertifikasi
        </label>
        <input
          id="typed-signature-input"
          type="text"
          value={typedSignature}
          onChange={(e) => handleTypedChange(e.target.value)}
          placeholder={signerNameHint ? `Contoh: ${signerNameHint}` : 'Ketik nama lengkap Anda'}
          className="h-11 w-full rounded-xl border border-[#D8CEBF] bg-white px-3 text-sm text-[#261B19]"
        />
      </div>
    </div>
  );
}
