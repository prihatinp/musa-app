// =====================================================================
// KONFIGURASI: ganti dengan URL Web App Apps Script Anda (.../exec)
// =====================================================================
const MUSA_API_URL = "https://script.google.com/macros/s/AKfycbwH2TJxaq-6tfOFJMLfFMbRqaM1ro0a-t2vs-mbKm0yx0rodVMeRqMgjsCk6TK_-p7onA/exec";

const Musa = (function () {

  let currentUser = { nama: 'Rekan Musashi', role: 'User' };
  let recognition = null;
  let isListening = false;

  // ============ API HELPER ============
  function apiGet(action, params) {
    const url = new URL(MUSA_API_URL);
    url.searchParams.set('action', action);
    Object.keys(params || {}).forEach(k => {
      if (params[k] !== undefined && params[k] !== null) url.searchParams.set(k, params[k]);
    });
    return fetch(url.toString()).then(r => r.json());
  }

  function apiPost(action, body) {
    // Content-Type WAJIB text/plain agar browser tidak mengirim preflight
    // OPTIONS (Apps Script Web App tidak menanganinya dengan baik).
    return fetch(MUSA_API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(Object.assign({ action: action }, body))
    }).then(r => r.json());
  }

  function init() {
    if (!MUSA_API_URL || MUSA_API_URL.indexOf('PASTE_URL') !== -1) {
      alert('MUSA belum dikonfigurasi. Admin perlu mengisi MUSA_API_URL di js/app.js dengan URL Web App Apps Script yang sudah di-deploy.');
      return;
    }
    bindNav();
    bindSidebarToggle();
    bindDropzone();
    setFaceState('idle');
    setFaceState('idle', true);
    initSpeechRecognition();
    loadVoices();
    if (window.speechSynthesis) {
      window.speechSynthesis.onvoiceschanged = loadVoices;
    }
    loadUserThenStart();
  }

  // ============ USER (SEDERHANA, BERBASIS NAMA) ============
  function loadUserThenStart() {
    const saved = localStorage.getItem('musa_user_name');
    if (saved) {
      fetchUser(saved);
    } else {
      const modal = new bootstrap.Modal(document.getElementById('nameModal'));
      modal.show();
    }
  }

  function saveUserName() {
    const name = document.getElementById('inputUserName').value.trim();
    if (!name) return;
    localStorage.setItem('musa_user_name', name);
    bootstrap.Modal.getInstance(document.getElementById('nameModal')).hide();
    fetchUser(name);
  }

  function fetchUser(name) {
    apiGet('getUser', { name: name }).then(user => {
      currentUser = user;
      document.getElementById('userNameLabel').textContent = user.nama;
      document.getElementById('welcomeName').textContent = user.nama;
      loadDashboard();
      loadKategoriDropdowns();
      renderWelcomeMsg();
    });
  }

  // ============ NAV ============
  function bindNav() {
    document.querySelectorAll('#musaNav .nav-link').forEach(link => {
      link.addEventListener('click', e => { e.preventDefault(); goTo(link.dataset.page); });
    });
  }

  function goTo(page) {
    document.querySelectorAll('.musa-page').forEach(p => p.classList.remove('active'));
    document.getElementById('page-' + page).classList.add('active');
    document.querySelectorAll('#musaNav .nav-link').forEach(l => l.classList.remove('active'));
    const link = document.querySelector('#musaNav .nav-link[data-page="' + page + '"]');
    if (link) link.classList.add('active');
    closeSidebar();

    if (page === 'knowledge') loadKnowledge('Semua');
    if (page === 'machines') loadMachines('Semua');
    if (page === 'maintenance') loadMaintenanceList('Semua');
    if (page === 'admin') loadAdmin();
    if (page === 'dashboard') loadDashboard();
  }

  function bindSidebarToggle() {
    const btn = document.getElementById('btnSidebarToggle');
    const sidebar = document.getElementById('musaSidebar');
    const backdrop = document.getElementById('sidebarBackdrop');
    btn.addEventListener('click', () => { sidebar.classList.add('open'); backdrop.classList.add('show'); });
    backdrop.addEventListener('click', closeSidebar);
  }
  function closeSidebar() {
    document.getElementById('musaSidebar').classList.remove('open');
    document.getElementById('sidebarBackdrop').classList.remove('show');
  }

  // ============ MASCOT STATE ============
  function setFaceState(state, isVoicePage) {
    const suffix = isVoicePage ? 'Voice' : '';
    const faceEl = document.getElementById('robotFace' + suffix);
    if (!faceEl) return;
    faceEl.classList.remove('idle', 'listening', 'thinking', 'happy', 'speaking');
    faceEl.classList.add(state);
    const statusMap = { idle: 'Ready', listening: 'Mendengarkan...', thinking: 'Berpikir...', happy: 'Senang membantu!', speaking: 'Berbicara...' };
    const statusEl = document.getElementById('faceStatus' + suffix);
    if (statusEl) statusEl.textContent = statusMap[state] || 'Ready';
    const miniStatus = document.getElementById('miniStatus');
    if (miniStatus && !isVoicePage) miniStatus.textContent = statusMap[state] || 'Ready';
    if (state === 'happy') setTimeout(() => setFaceState('idle', isVoicePage), 1800);
  }

  // ============ DASHBOARD ============
  function loadDashboard() {
    apiGet('getDashboardStats').then(stats => {
      document.getElementById('statDocs').textContent = stats.documents;
      document.getElementById('statMachines').textContent = stats.machines;
      document.getElementById('statMaint').textContent = stats.maintenance;
      document.getElementById('statChats').textContent = stats.chats;
    });
  }

  // ============ CHAT ============
  function renderWelcomeMsg() {
    appendMsg('musa', 'Halo ' + currentUser.nama + '! Saya MUSA, Musashi Utility & Service Assistant.\nAda yang bisa saya bantu hari ini? Tanyakan SOP, manual mesin, troubleshooting, atau maintenance.', []);
  }

  function appendMsg(type, text, sources) {
    const win = document.getElementById('chatWindow');
    const div = document.createElement('div');
    div.className = 'msg ' + type;
    div.textContent = text;
    if (sources && sources.length) {
      const srcDiv = document.createElement('div');
      srcDiv.className = 'msg-sources';
      srcDiv.innerHTML = 'Sumber: ' + sources.map(s => '<span>' + s.nama + '</span>').join('');
      div.appendChild(srcDiv);
    }
    win.appendChild(div);
    win.scrollTop = win.scrollHeight;
  }

  function sendChat() {
    const input = document.getElementById('chatInput');
    const text = input.value.trim();
    if (!text) return;
    appendMsg('user', text, []);
    input.value = '';
    setFaceState('thinking');

    apiPost('chat', { message: text, userName: currentUser.nama }).then(res => {
      setFaceState('happy');
      appendMsg('musa', res.reply, res.sources);
      loadDashboard();
    }).catch(err => {
      setFaceState('idle');
      appendMsg('musa', 'Maaf, terjadi kendala: ' + err.message, []);
    });
  }

  function clearChat() {
    document.getElementById('chatWindow').innerHTML = '';
    renderWelcomeMsg();
  }

  // ============ VOICE (langsung, tanpa popup - GitHub Pages = secure context) ============
  function initSpeechRecognition() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) return;
    recognition = new SR();
    recognition.lang = 'id-ID';
    recognition.continuous = false;
    recognition.interimResults = false;
  }

  function startRecognition(onResult, isVoicePage) {
    if (!recognition) { alert('Browser Anda tidak mendukung Web Speech API. Gunakan Chrome/Edge terbaru.'); return; }
    isListening = true;
    setFaceState('listening', isVoicePage);
    if (isVoicePage) {
      document.getElementById('btnVoiceMain').classList.add('listening');
      document.getElementById('voiceTranscript').textContent = 'Mendengarkan...';
    }
    recognition.onresult = e => {
      const transcript = e.results[0][0].transcript;
      if (isVoicePage) document.getElementById('voiceTranscript').textContent = 'Anda: ' + transcript;
      onResult(transcript);
    };
    recognition.onerror = e => {
      isListening = false;
      setFaceState('idle', isVoicePage);
      if (isVoicePage) {
        document.getElementById('btnVoiceMain').classList.remove('listening');
        document.getElementById('voiceTranscript').textContent = 'Error: ' + e.error + '. Coba lagi.';
      }
    };
    recognition.onend = () => {
      isListening = false;
      if (isVoicePage) document.getElementById('btnVoiceMain').classList.remove('listening');
    };
    try { recognition.start(); } catch (e) { /* sudah berjalan */ }
  }

  function toggleQuickVoice() {
    const btn = document.getElementById('chatMicBtn');
    btn.classList.add('btn-danger');
    startRecognition(transcript => {
      btn.classList.remove('btn-danger');
      document.getElementById('chatInput').value = transcript;
      sendChat();
    }, false);
  }

  // ============ PEMILIHAN SUARA TTS ============
  let availableVoices = [];

  function loadVoices() {
    if (!window.speechSynthesis) return;
    availableVoices = window.speechSynthesis.getVoices();
    if (!availableVoices.length) return; // belum siap, akan dipanggil ulang oleh onvoiceschanged
    populateVoiceSelect();
  }

  function populateVoiceSelect() {
    const sel = document.getElementById('voiceSelect');
    if (!sel) return;
    // Prioritaskan suara Bahasa Indonesia, tapi tetap tampilkan semua sebagai cadangan
    // (banyak perangkat cuma punya 1 suara id-ID, jadi opsi lain tetap berguna).
    const idVoices = availableVoices.filter(v => v.lang && v.lang.toLowerCase().startsWith('id'));
    const otherVoices = availableVoices.filter(v => !(v.lang && v.lang.toLowerCase().startsWith('id')));
    const ordered = idVoices.concat(otherVoices);

    sel.innerHTML = ordered.map(v =>
      '<option value="' + v.voiceURI + '">' + v.name + ' (' + v.lang + ')' + (guessGender(v.name) ? ' · ' + guessGender(v.name) : '') + '</option>'
    ).join('');

    const saved = localStorage.getItem('musa_voice_uri');
    if (saved && ordered.some(v => v.voiceURI === saved)) {
      sel.value = saved;
    } else {
      // Coba tebak & pilih otomatis suara laki-laki Indonesia kalau tersedia
      const maleId = idVoices.find(v => guessGender(v.name) === 'Laki-laki');
      if (maleId) sel.value = maleId.voiceURI;
    }
  }

  // Web Speech API tidak punya field gender resmi, jadi ditebak dari nama suara
  // (nama umum yang dipakai Windows/Edge/Google/Apple untuk suara Indonesia & suara umum lain).
  function guessGender(name) {
    const n = name.toLowerCase();
    const male = ['ardi', 'male', 'pria', 'david', 'daniel', 'james', 'alex', 'tom', 'fred', 'oliver', 'ryan', 'george', 'mark', 'guy'];
    const female = ['gadis', 'female', 'wanita', 'putri', 'siti', 'samantha', 'susan', 'karen', 'zira', 'victoria', 'moira', 'tessa', 'kate'];
    if (male.some(m => n.indexOf(m) !== -1)) return 'Laki-laki';
    if (female.some(f => n.indexOf(f) !== -1)) return 'Perempuan';
    return '';
  }

  function saveVoiceChoice() {
    const sel = document.getElementById('voiceSelect');
    if (sel && sel.value) localStorage.setItem('musa_voice_uri', sel.value);
  }

  function testVoice() {
    speak('Halo, saya MUSA. Ini contoh suara yang akan saya pakai untuk menjawab Anda.', true);
  }

  function getSelectedVoice() {
    const uri = localStorage.getItem('musa_voice_uri');
    if (!uri) return null;
    return availableVoices.find(v => v.voiceURI === uri) || null;
  }

  function speak(text, isVoicePage) {
    if (!window.speechSynthesis) { setFaceState('happy', isVoicePage); return; }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    const chosen = getSelectedVoice();
    if (chosen) {
      utter.voice = chosen;
      utter.lang = chosen.lang;
    } else {
      utter.lang = 'id-ID';
    }
    utter.rate = 1.0;
    setFaceState('speaking', isVoicePage);
    utter.onend = () => setFaceState('happy', isVoicePage);
    window.speechSynthesis.speak(utter);
  }

  function toggleVoice() {
    if (isListening) return;
    startRecognition(transcript => {
      setFaceState('thinking', true);
      apiPost('chat', { message: transcript, userName: currentUser.nama }).then(res => {
        const box = document.getElementById('voiceTranscript');
        box.textContent = 'Anda: ' + transcript + '\n\nMUSA: ' + res.reply;
        speak(res.reply, true);
        loadDashboard();
      }).catch(() => setFaceState('idle', true));
    }, true);
  }

  // ============ UPLOAD ============
  let pendingFiles = [];
  function bindDropzone() {
    const zone = document.getElementById('dropZone');
    const input = document.getElementById('fileInput');
    zone.addEventListener('click', () => input.click());
    zone.addEventListener('dragover', e => { e.preventDefault(); zone.style.borderColor = '#d81f2a'; });
    zone.addEventListener('dragleave', () => zone.style.borderColor = '');
    zone.addEventListener('drop', e => { e.preventDefault(); handleFiles(e.dataTransfer.files); });
    input.addEventListener('change', () => handleFiles(input.files));
  }

  function handleFiles(fileList) {
    pendingFiles = Array.from(fileList);
    const list = document.getElementById('uploadFileList');
    list.innerHTML = '';
    pendingFiles.forEach(f => {
      const div = document.createElement('div');
      div.className = 'upload-file-item';
      div.innerHTML = '<span><i class="bi bi-file-earmark"></i> ' + f.name + '</span><span>' + (f.size / 1024).toFixed(1) + ' KB</span>';
      list.appendChild(div);
    });
  }

  function loadKategoriDropdowns() {
    apiGet('getKategori').then(list => {
      fillSelect('uploadKategori', list);
      fillPills('knowledgeCategoryPills', ['Semua'].concat(list), cat => loadKnowledge(cat));
    });
    apiGet('getMachineKategori').then(list => {
      fillSelect('mKategori', list);
      fillPills('machineCategoryPills', ['Semua'].concat(list), cat => loadMachines(cat));
    });
    apiGet('getMaintenanceTipe').then(list => {
      fillSelect('tTipe', list);
      fillPills('maintenanceCategoryPills', ['Semua'].concat(list), cat => loadMaintenanceList(cat));
    });
  }

  function fillSelect(id, list) {
    document.getElementById(id).innerHTML = list.map(x => '<option value="' + x + '">' + x + '</option>').join('');
  }
  function fillPills(containerId, list, onClick) {
    const el = document.getElementById(containerId);
    el.innerHTML = '';
    list.forEach((cat, i) => {
      const span = document.createElement('span');
      span.className = 'pill' + (i === 0 ? ' active' : '');
      span.textContent = cat;
      span.onclick = () => {
        el.querySelectorAll('.pill').forEach(p => p.classList.remove('active'));
        span.classList.add('active');
        onClick(cat);
      };
      el.appendChild(span);
    });
  }

  // Upload butuh file diubah ke base64 dulu (dikirim lewat POST text/plain
  // sebagai bagian dari JSON, sama seperti versi Apps Script HtmlService).
  function uploadFiles() {
    if (!pendingFiles.length) { showToast('Pilih file terlebih dahulu.'); return; }
    const kategori = document.getElementById('uploadKategori').value;
    const tags = document.getElementById('uploadTags').value;
    const wrap = document.getElementById('uploadProgressWrap');
    const bar = document.getElementById('uploadProgressBar');
    wrap.classList.remove('d-none');
    const total = pendingFiles.length;
    let done = 0;

    pendingFiles.forEach(file => {
      const reader = new FileReader();
      reader.onload = e => {
        const base64 = e.target.result.split(',')[1];
        apiPost('uploadDocument', {
          base64Data: base64, fileName: file.name, mimeType: file.type || 'application/octet-stream',
          kategori: kategori, tags: tags, uploadedBy: currentUser.nama
        }).then(res => {
          done++;
          bar.style.width = Math.round((done / total) * 100) + '%';
          showToast(res.message || (res.success ? 'Upload berhasil' : 'Upload gagal'));
          if (done === total) {
            pendingFiles = [];
            document.getElementById('uploadFileList').innerHTML = '';
            document.getElementById('fileInput').value = '';
            loadDashboard();
          }
        }).catch(err => { done++; showToast('Gagal upload: ' + err.message); });
      };
      reader.readAsDataURL(file);
    });
  }

  // ============ KNOWLEDGE CENTER ============
  function loadKnowledge(kategori) {
    apiGet('getDocuments', { kategori: kategori }).then(renderDocCards);
  }
  function searchDocs() {
    const q = document.getElementById('knowledgeSearch').value.trim();
    if (!q) { loadKnowledge('Semua'); return; }
    apiGet('searchDocuments', { q: q }).then(renderDocCards);
  }
  function renderDocCards(docs) {
    const el = document.getElementById('knowledgeList');
    el.innerHTML = '';
    if (!docs.length) { el.innerHTML = '<div class="col-12 text-muted">Belum ada dokumen.</div>'; return; }
    docs.forEach(d => {
      const col = document.createElement('div');
      col.className = 'col-md-6 col-lg-4';
      col.innerHTML =
        '<div class="doc-card">' +
        '<span class="cat-badge">' + d.kategori + '</span>' +
        '<div class="doc-title">' + d.nama + '</div>' +
        '<div class="doc-snippet">' + (d.cuplikan ? d.cuplikan.substring(0, 120) + '...' : 'Diupload oleh ' + (d.uploadedBy || '-')) + '</div>' +
        '<div class="card-actions">' +
        '<button class="btn btn-musa-outline" onclick="Musa.openDoc(\'' + d.id + '\')"><i class="bi bi-box-arrow-up-right"></i> Buka</button>' +
        '<button class="btn btn-outline-danger" onclick="Musa.deleteDoc(\'' + d.id + '\')"><i class="bi bi-trash"></i></button>' +
        '</div></div>';
      el.appendChild(col);
    });
  }
  function openDoc(id) {
    apiGet('getDocumentFileUrl', { id: id }).then(res => { if (res.url) window.open(res.url, '_blank'); });
  }
  function deleteDoc(id) {
    if (!confirm('Hapus dokumen ini?')) return;
    apiPost('deleteDocument', { id: id }).then(() => { loadKnowledge('Semua'); loadDashboard(); });
  }

  // ============ MACHINE LIBRARY ============
  function loadMachines(kategori) {
    apiGet('getMachines', { kategori: kategori }).then(list => {
      const el = document.getElementById('machineList');
      el.innerHTML = '';
      if (!list.length) { el.innerHTML = '<div class="col-12 text-muted">Belum ada data mesin.</div>'; return; }
      list.forEach(m => {
        const col = document.createElement('div');
        col.className = 'col-md-6 col-lg-4';
        col.innerHTML =
          '<div class="machine-card">' +
          '<span class="cat-badge">' + m.kategori + '</span>' +
          '<div class="m-title">' + m.nama + '</div>' +
          '<div class="small text-muted mb-1"><i class="bi bi-geo-alt"></i> ' + (m.lokasi || '-') + '</div>' +
          '<div class="doc-snippet">' + (m.spesifikasi || '') + '</div>' +
          '<div class="card-actions"><button class="btn btn-outline-danger" onclick="Musa.deleteMachine(\'' + m.id + '\')"><i class="bi bi-trash"></i></button></div>' +
          '</div>';
        el.appendChild(col);
      });
    });
  }
  function addMachine() {
    const nama = document.getElementById('mNama').value.trim();
    if (!nama) { showToast('Nama mesin wajib diisi'); return; }
    apiPost('addMachine', { nama: nama, kategori: document.getElementById('mKategori').value, lokasi: document.getElementById('mLokasi').value, spesifikasi: document.getElementById('mSpesifikasi').value }).then(() => {
      bootstrap.Modal.getInstance(document.getElementById('machineModal')).hide();
      document.getElementById('mNama').value = ''; document.getElementById('mLokasi').value = ''; document.getElementById('mSpesifikasi').value = '';
      loadMachines('Semua'); loadDashboard();
      showToast('Mesin berhasil ditambahkan');
    });
  }
  function deleteMachine(id) {
    if (!confirm('Hapus mesin ini?')) return;
    apiPost('deleteMachine', { id: id }).then(() => { loadMachines('Semua'); loadDashboard(); });
  }

  // ============ MAINTENANCE LIBRARY ============
  function loadMaintenanceList(tipe) {
    apiGet('getMaintenance', { tipe: tipe }).then(list => {
      const el = document.getElementById('maintenanceList');
      el.innerHTML = '';
      if (!list.length) { el.innerHTML = '<div class="col-12 text-muted">Belum ada data maintenance.</div>'; return; }
      list.forEach(t => {
        const col = document.createElement('div');
        col.className = 'col-md-6 col-lg-4';
        col.innerHTML =
          '<div class="maint-card">' +
          '<span class="cat-badge">' + t.tipe + '</span>' +
          '<div class="t-title">' + t.judul + '</div>' +
          '<div class="doc-snippet">' + (t.konten || '').substring(0, 140) + '...</div>' +
          '<div class="card-actions"><button class="btn btn-outline-danger" onclick="Musa.deleteMaintenance(\'' + t.id + '\')"><i class="bi bi-trash"></i></button></div>' +
          '</div>';
        el.appendChild(col);
      });
    });
  }
  function addMaintenance() {
    const judul = document.getElementById('tJudul').value.trim();
    if (!judul) { showToast('Judul wajib diisi'); return; }
    apiPost('addMaintenance', { tipe: document.getElementById('tTipe').value, judul: judul, konten: document.getElementById('tKonten').value }).then(() => {
      bootstrap.Modal.getInstance(document.getElementById('maintenanceModal')).hide();
      document.getElementById('tJudul').value = ''; document.getElementById('tKonten').value = '';
      loadMaintenanceList('Semua'); loadDashboard();
      showToast('Entri maintenance ditambahkan');
    });
  }
  function deleteMaintenance(id) {
    if (!confirm('Hapus entri ini?')) return;
    apiPost('deleteMaintenance', { id: id }).then(() => { loadMaintenanceList('Semua'); loadDashboard(); });
  }

  // ============ ADMIN ============
  function loadAdmin() {
    apiGet('getUsers').then(users => {
      const tbody = document.querySelector('#userTable tbody');
      tbody.innerHTML = '';
      users.forEach(u => {
        const tr = document.createElement('tr');
        tr.innerHTML = '<td>' + u.nama + '</td><td>' +
          '<select class="form-select form-select-sm" onchange="Musa.updateRole(\'' + u.id + '\', this.value)">' +
          ['User', 'Supervisor', 'Admin'].map(r => '<option value="' + r + '"' + (r === u.role ? ' selected' : '') + '>' + r + '</option>').join('') +
          '</select></td>' +
          '<td><button class="btn btn-sm btn-outline-danger" onclick="Musa.deleteUser(\'' + u.id + '\')"><i class="bi bi-trash"></i></button></td>';
        tbody.appendChild(tr);
      });
    });
    apiGet('getSettings').then(cfg => {
      document.getElementById('aiProvider').value = cfg.aiProvider || 'none';
    });
  }
  function updateRole(id, role) {
    apiPost('updateUserRole', { id: id, role: role }).then(() => showToast('Role diperbarui'));
  }
  function deleteUser(id) {
    if (!confirm('Hapus user ini?')) return;
    apiPost('deleteUser', { id: id }).then(loadAdmin);
  }
  function saveSettings() {
    const provider = document.getElementById('aiProvider').value;
    const claudeKey = document.getElementById('claudeKey').value;
    const geminiKey = document.getElementById('geminiKey').value;
    apiPost('saveSettings', { provider: provider, claudeKey: claudeKey, geminiKey: geminiKey }).then(res => showToast(res.message));
  }

  // ============ TOAST ============
  function showToast(msg) {
    document.getElementById('musaToastBody').textContent = msg;
    new bootstrap.Toast(document.getElementById('musaToast')).show();
  }

  return {
    init, goTo, sendChat, clearChat, toggleQuickVoice, toggleVoice, uploadFiles, searchDocs, openDoc, deleteDoc,
    addMachine, deleteMachine, addMaintenance, deleteMaintenance, updateRole, deleteUser, saveSettings, saveUserName,
    saveVoiceChoice, testVoice
  };
})();

document.addEventListener('DOMContentLoaded', Musa.init);
