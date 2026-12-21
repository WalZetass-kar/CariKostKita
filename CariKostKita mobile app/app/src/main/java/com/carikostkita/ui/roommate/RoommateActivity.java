package com.carikostkita.ui.roommate;

import android.content.Intent;
import android.os.Bundle;
import android.view.View;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.Toast;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.appcompat.app.AppCompatActivity;
import androidx.appcompat.app.AlertDialog;
import androidx.core.content.ContextCompat;
import androidx.recyclerview.widget.LinearLayoutManager;
import androidx.recyclerview.widget.RecyclerView;
import androidx.swiperefreshlayout.widget.SwipeRefreshLayout;
import com.carikostkita.R;
import com.carikostkita.data.model.RoommatePost;
import com.carikostkita.data.model.RoommateGroup;
import com.carikostkita.data.repository.DataCallback;
import com.carikostkita.data.repository.RoommateRepository;
import com.carikostkita.ui.adapter.RoommateAdapter;
import com.carikostkita.util.PageHeader;
import com.google.android.material.floatingactionbutton.ExtendedFloatingActionButton;
import java.util.List;

public class RoommateActivity extends AppCompatActivity {

    private RoommateRepository repository;
    private RoommateAdapter adapter;

    private SwipeRefreshLayout swipeRefresh;
    private RecyclerView rvRoommates;
    private ProgressBar pbLoading;
    private View layoutEmpty;
    private ExtendedFloatingActionButton fabAdd;

    private TextView chipAll, chipUnri, chipUir, chipUin, chipPutra, chipPutri;

    private String selectedCampus = null;
    private String selectedGender = null;

    private final ActivityResultLauncher<Intent> addLauncher =
            registerForActivityResult(new ActivityResultContracts.StartActivityForResult(), result -> {
                if (result.getResultCode() == RESULT_OK) {
                    loadRoommates(false);
                }
            });

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_roommate);

        repository = new RoommateRepository(this);

        // Header bind
        PageHeader.bind(findViewById(android.R.id.content), "Cari Teman Sekamar",
                "Hemat biaya kost hingga 50% di Pekanbaru");

        findViewById(R.id.btn_roommate_back).setOnClickListener(v -> finish());

        // Views
        swipeRefresh = findViewById(R.id.swipe_refresh_roommate);
        rvRoommates = findViewById(R.id.rv_roommates);
        pbLoading = findViewById(R.id.pb_roommate_loading);
        layoutEmpty = findViewById(R.id.layout_roommate_empty);
        fabAdd = findViewById(R.id.fab_add_roommate);

        chipAll = findViewById(R.id.chip_roommate_all);
        chipUnri = findViewById(R.id.chip_roommate_unri);
        chipUir = findViewById(R.id.chip_roommate_uir);
        chipUin = findViewById(R.id.chip_roommate_uin);
        chipPutra = findViewById(R.id.chip_roommate_putra);
        chipPutri = findViewById(R.id.chip_roommate_putri);

        // Setup RecyclerView
        rvRoommates.setLayoutManager(new LinearLayoutManager(this));
        adapter = new RoommateAdapter(this);
        adapter.setCompatibilityListener((post, button) -> repository.getCompatibility(post.getId(), new DataCallback<Integer>() {
            @Override public void onSuccess(Integer score) {
                button.setText(score != null && score >= 0 ? score + "% cocok" : "Lengkapi profil");
            }
            @Override public void onError(String message) { Toast.makeText(RoommateActivity.this, message, Toast.LENGTH_SHORT).show(); }
        }));
        rvRoommates.setAdapter(adapter);

        // Setup filter clicks
        setupFilterChips();

        swipeRefresh.setOnRefreshListener(() -> loadRoommates(false));

        View.OnClickListener openPostAction = v -> {
            Intent intent = new Intent(this, AddRoommateActivity.class);
            addLauncher.launch(intent);
        };
        fabAdd.setOnClickListener(openPostAction);
        findViewById(R.id.btn_roommate_empty_post).setOnClickListener(openPostAction);
        findViewById(R.id.btn_roommate_groups).setOnClickListener(v -> showGroupsDialog());

        loadRoommates(true);
    }

    private void setupFilterChips() {
        chipAll.setOnClickListener(v -> {
            selectedCampus = null;
            selectedGender = null;
            updateChipStyles();
            loadRoommates(false);
        });

        chipUnri.setOnClickListener(v -> toggleCampus("UNRI"));
        chipUir.setOnClickListener(v -> toggleCampus("UIR"));
        chipUin.setOnClickListener(v -> toggleCampus("UIN"));

        chipPutra.setOnClickListener(v -> toggleGender("PUTRA"));
        chipPutri.setOnClickListener(v -> toggleGender("PUTRI"));
    }

    private void toggleCampus(String campus) {
        selectedCampus = campus.equals(selectedCampus) ? null : campus;
        updateChipStyles();
        loadRoommates(false);
    }

    private void toggleGender(String gender) {
        selectedGender = gender.equals(selectedGender) ? null : gender;
        updateChipStyles();
        loadRoommates(false);
    }

    private void updateChipStyles() {
        setChipSelected(chipAll, selectedCampus == null && selectedGender == null);
        setChipSelected(chipUnri, "UNRI".equals(selectedCampus));
        setChipSelected(chipUir, "UIR".equals(selectedCampus));
        setChipSelected(chipUin, "UIN".equals(selectedCampus));
        setChipSelected(chipPutra, "PUTRA".equals(selectedGender));
        setChipSelected(chipPutri, "PUTRI".equals(selectedGender));
    }

    private void setChipSelected(TextView chip, boolean isSel) {
        chip.setBackgroundResource(isSel ? R.drawable.bg_badge_kategori_selected : R.drawable.bg_badge_kategori_unselected);
        chip.setTextColor(ContextCompat.getColor(this, isSel ? R.color.white : R.color.text_secondary));
    }

    private void loadRoommates(boolean showSpinner) {
        if (showSpinner) pbLoading.setVisibility(View.VISIBLE);

        repository.getRoommates(selectedCampus, selectedGender, null, null, new DataCallback<List<RoommatePost>>() {
            @Override
            public void onSuccess(List<RoommatePost> data) {
                pbLoading.setVisibility(View.GONE);
                swipeRefresh.setRefreshing(false);

                if (data == null || data.isEmpty()) {
                    layoutEmpty.setVisibility(View.VISIBLE);
                    rvRoommates.setVisibility(View.GONE);
                } else {
                    layoutEmpty.setVisibility(View.GONE);
                    rvRoommates.setVisibility(View.VISIBLE);
                    adapter.setData(data);
                }
            }

            @Override
            public void onError(String message) {
                pbLoading.setVisibility(View.GONE);
                swipeRefresh.setRefreshing(false);
                Toast.makeText(RoommateActivity.this, message, Toast.LENGTH_SHORT).show();
            }
        });
    }

    private EditText groupField(String hint, int inputType) {
        EditText field = new EditText(this);
        field.setHint(hint); field.setInputType(inputType);
        field.setPadding(28, 16, 28, 16);
        return field;
    }

    private void showGroupsDialog() {
        repository.getMyGroups(new DataCallback<List<RoommateGroup>>() {
            @Override public void onSuccess(List<RoommateGroup> groups) {
                StringBuilder text = new StringBuilder();
                if (groups == null || groups.isEmpty()) text.append("Belum ada grup patungan. Buat grup atau gabung dengan kode undangan.");
                else for (RoommateGroup group : groups) text.append(group.getName()).append(" · ").append(group.getMemberCount()).append("/").append(group.getMaxMembers()).append(" anggota\nKode: ").append(group.getInviteCode()).append("\nPatungan: Rp ").append(Math.round(group.getEstimatedSharePerMember())).append(" / orang\n\n");
                new AlertDialog.Builder(RoommateActivity.this).setTitle("Grup Patungan Saya").setMessage(text.toString())
                        .setNegativeButton("Gabung kode", (d, w) -> showJoinDialog()).setNeutralButton("Buat grup", (d, w) -> showCreateGroupDialog()).setPositiveButton("Tutup", null).show();
            }
            @Override public void onError(String message) { Toast.makeText(RoommateActivity.this, message, Toast.LENGTH_SHORT).show(); }
        });
    }

    private void showJoinDialog() {
        EditText code = groupField("Kode undangan", android.text.InputType.TYPE_CLASS_TEXT | android.text.InputType.TYPE_TEXT_FLAG_CAP_CHARACTERS);
        new AlertDialog.Builder(this).setTitle("Gabung Grup Patungan").setView(code).setNegativeButton("Batal", null).setPositiveButton("Gabung", (d, w) -> repository.joinGroup(code.getText().toString().trim(), new DataCallback<RoommateGroup>() {
            @Override public void onSuccess(RoommateGroup data) { Toast.makeText(RoommateActivity.this, "Berhasil bergabung ke " + data.getName(), Toast.LENGTH_LONG).show(); }
            @Override public void onError(String message) { Toast.makeText(RoommateActivity.this, message, Toast.LENGTH_SHORT).show(); }
        })).show();
    }

    private void showCreateGroupDialog() {
        LinearLayout form = new LinearLayout(this); form.setOrientation(LinearLayout.VERTICAL); form.setPadding(42, 12, 42, 0);
        EditText name = groupField("Nama grup", android.text.InputType.TYPE_CLASS_TEXT);
        EditText area = groupField("Target area (opsional)", android.text.InputType.TYPE_CLASS_TEXT);
        EditText rent = groupField("Estimasi sewa per bulan (Rp)", android.text.InputType.TYPE_CLASS_NUMBER);
        EditText capacity = groupField("Jumlah anggota 2 sampai 6", android.text.InputType.TYPE_CLASS_NUMBER); capacity.setText("2");
        form.addView(name); form.addView(area); form.addView(rent); form.addView(capacity);
        new AlertDialog.Builder(this).setTitle("Buat Grup Patungan").setView(form).setNegativeButton("Batal", null).setPositiveButton("Buat", (d, w) -> {
            try {
                repository.createGroup(name.getText().toString().trim(), area.getText().toString().trim(), Integer.parseInt(rent.getText().toString()), Integer.parseInt(capacity.getText().toString()), new DataCallback<RoommateGroup>() {
                    @Override public void onSuccess(RoommateGroup data) { Toast.makeText(RoommateActivity.this, "Grup dibuat. Kode: " + data.getInviteCode(), Toast.LENGTH_LONG).show(); }
                    @Override public void onError(String message) { Toast.makeText(RoommateActivity.this, message, Toast.LENGTH_SHORT).show(); }
                });
            } catch (NumberFormatException e) { Toast.makeText(RoommateActivity.this, "Masukkan nominal dan jumlah anggota yang valid.", Toast.LENGTH_SHORT).show(); }
        }).show();
    }
}
