// ---------------- CONFIGURE ----------------
// Replace these with your Supabase project values:
const SUPABASE_URL = "https://gbvilwamdryoumpkobfi.supabase.co";
const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imdidmlsd2FtZHJ5b3VtcGtvYmZpIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTUwOTM5NjksImV4cCI6MjA3MDY2OTk2OX0.pMK_ngcRpsRxf0I-sQyJ_UsX4xLQ569KhPpY5y9UtMs";

const supabase = supabaseJs.createClient
  ? supabaseJs.createClient(SUPABASE_URL, SUPABASE_ANON_KEY) // some CDNs expose different name
  : supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// quick alias
const s = supabase;

let loggedInUserEmail = null;
let loggedInUser = null;

// ---------------- HELPERS ----------------
function qs(id){ return document.getElementById(id); }
function el(tag, cls){ const d=document.createElement(tag); if(cls) d.className=cls; return d; }
const timeToLocal = ts => ts ? new Date(ts).toLocaleString() : '';

// ---------------- UI ELEMENTS ----------------
const loginScreen = qs('login-screen');
const appWrap = qs('app');
const loginBtn = qs('login-btn');
const emailInput = qs('email');
const passwordInput = qs('password');
const loginError = qs('login-error');
const togglePassword = qs('toggle-password');
const capsWarning = qs('caps-warning');

const logoutBtn = qs('logout-btn');
const userWelcome = qs('user-welcome');
const topWelcome = qs('top-welcome');

const postsArea = qs('posts-area');
const postBar = qs('post-bar');
const postPrompt = qs('post-prompt');
const postDialog = qs('post-dialog');
const postTypeSelect = qs('new-post-type');
const newPostText = qs('new-post-text');
const newPostMedia = qs('new-post-media');
const newPostPollOptions = qs('new-post-poll-options');
const newPostPollExpiry = qs('new-post-poll-expiry');
const newPostPollMulti = qs('new-post-poll-multi');
const postSubmit = qs('post-submit');
const postCancel = qs('post-cancel');
const postError = qs('post-error');

const refreshBtn = qs('refresh-btn');
const filterOpenBtn = qs('filter-open-btn');
const filterPanel = qs('filter-panel');
const filterUser = qs('filter-user');
const filterType = qs('filter-type');
const filterSort = qs('filter-sort');
const applyFilters = qs('apply-filters');

const subtabButtons = Array.from(document.querySelectorAll('.subtab'));
const navButtons = Array.from(document.querySelectorAll('.nav-btn'));

// ---------------- LOGIN UX ----------------
togglePassword.addEventListener('click', () => {
  passwordInput.type = passwordInput.type === 'password' ? 'text' : 'password';
  togglePassword.classList.toggle('fa-eye-slash');
});

passwordInput.addEventListener('keyup', (e) => {
  capsWarning.classList.toggle('hidden', !e.getModifierState('CapsLock'));
});

// allow Enter on email/password
[emailInput, passwordInput].forEach(inp => {
  inp.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') loginBtn.click();
  });
});

// ---------------- AUTH ----------------
loginBtn.addEventListener('click', async () => {
  loginError.textContent = '';
  const email = emailInput.value.trim();
  const password = passwordInput.value.trim();
  if (!email || !password) { loginError.textContent = 'Enter email and password'; return; }

  try {
    const { data, error } = await s.auth.signInWithPassword({ email, password });
    if (error) { loginError.textContent = error.message; return; }
    if (!data || !data.user) { loginError.textContent = 'Login failed'; return; }

    loggedInUser = data.user;
    loggedInUserEmail = data.user.email;
    onLoggedIn();
  } catch (err) {
    loginError.textContent = err.message || 'Login error';
  }
});

logoutBtn.addEventListener('click', async () => {
  await s.auth.signOut();
  loggedInUser = null; loggedInUserEmail = null;
  appWrap.classList.add('hidden'); loginScreen.classList.remove('hidden');
  emailInput.value = ''; passwordInput.value = '';
});

// ---------------- ON LOGIN ----------------
function onLoggedIn(){
  loginScreen.classList.add('hidden');
  appWrap.classList.remove('hidden');
  userWelcome.textContent = loggedInUserEmail;
  topWelcome.textContent = 'Welcome, ' + (loggedInUserEmail || '');
  // default show posts tab:
  document.querySelectorAll('.tab-content').forEach(t => t.classList.add('hidden'));
  qs('tab-posts').classList.remove('hidden');
  navButtons.forEach(b => b.classList.remove('active'));
  navButtons[0].classList.add('active');

  // initialize features
  setupTabNav();
  setupSubtabs();
  setupPostDialogLogic();
  setupPostEnhancements();
  loadPosts();
}

// ---------------- NAVIGATION ----------------
function setupTabNav(){
  navButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      navButtons.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      const tab = btn.dataset.tab;
      document.querySelectorAll('.tab-content').forEach(t => t.classList.add('hidden'));
      qs(tab).classList.remove('hidden');
    });
  });
}

function setupSubtabs(){
  subtabButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      subtabButtons.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      loadPosts(); // refresh with new filter
    });
  });
}

// ---------------- FILTERS ----------------
filterOpenBtn.addEventListener('click', () => filterPanel.classList.toggle('hidden'));
applyFilters.addEventListener('click', () => {
  filterPanel.classList.add('hidden');
  loadPosts();
});
refreshBtn.addEventListener('click', () => loadPosts());

// ---------------- POST DIALOG UI ----------------
postPrompt.addEventListener('click', () => {
  openPostDialog();
});
function openPostDialog(){
  postDialog.classList.remove('hidden');
  postError.textContent = '';
  postTypeSelect.value = 'text';
  updatePostDialogVisibility();
}
postCancel.addEventListener('click', () => postDialog.classList.add('hidden'));
postTypeSelect.addEventListener('change', updatePostDialogVisibility);

function updatePostDialogVisibility(){
  const t = postTypeSelect.value;
  qs('new-post-text-area').classList.toggle('hidden', t !== 'text');
  qs('new-post-media-area').classList.toggle('hidden', t !== 'media');
  qs('new-post-poll-area').classList.toggle('hidden', t !== 'poll');
}

// ---------------- STORAGE HELPERS ----------------
async function uploadMedia(file){
  if (!file) return null;
  // ensure you created a public bucket named 'media' in Supabase storage
  const filename = `${Date.now()}_${file.name.replace(/\s+/g,'_')}`;
  const { data, error } = await s.storage.from('media').upload(filename, file, { upsert: false });
  if (error) { console.error('Upload error', error); return null; }
  // get public URL
  const { publicURL } = s.storage.from('media').getPublicUrl(filename);
  return publicURL || null;
}

// ---------------- POSTS CRUD & RENDER ----------------
async function loadPosts(){
  // Determine filter
  const activeSub = document.querySelector('.subtab.active')?.dataset.filter || 'recent';
  let q = s.from('posts').select('*').order('created_at', { ascending: false });

  // apply subtab
  const now = new Date();
  if (activeSub === 'recent') {
    const today = new Date(); today.setHours(0,0,0,0);
    q = q.gte('created_at', today.toISOString());
  } else if (activeSub === 'mine') {
    q = q.eq('user_email', loggedInUserEmail);
  }

  // apply filters
  const fUser = filterUser.value.trim();
  if (fUser) q = q.ilike('user_email', `%${fUser}%`);

  const fType = filterType.value;
  if (fType) q = q.eq('type', fType);

  const sort = filterSort.value;
  if (sort === 'oldest') q = q.order('created_at', { ascending: true });
  else q = q.order('created_at', { ascending: false });

  // fetch posts
  const { data: posts, error } = await q;
  postsArea.innerHTML = '';
  if (error) { postsArea.innerHTML = '<div class="muted">Error loading posts</div>'; console.error(error); return; }
  if (!posts || posts.length === 0) { postsArea.innerHTML = '<div class="muted">No posts yet</div>'; return; }

  // For each post, we fetch likes and comments (fine for small private community)
  for (const post of posts) {
    await renderPost(post);
  }
}

async function renderPost(post){
  // get likes count & whether current user liked
  const { data: likes } = await s.from('likes').select('*').eq('post_id', post.id);
  const likeCount = likes ? likes.length : 0;
  const userLiked = likes && likes.some(l => l.user_email === loggedInUserEmail);

  // get comments (most recent first)
  const { data: comments } = await s.from('comments').select('*').eq('post_id', post.id).order('created_at', { ascending: false });

  const postWrap = el('div','post-item');
  const main = el('div','post-main');

  // header
  const header = el('div','post-header');
  header.innerHTML = `<span>Posted by ${escapeHtml(post.user_email)}</span><span>${timeToLocal(post.created_at)}</span>`;

  // content area
  const content = el('div','post-content');
  if (post.type === 'media' && post.media_url) {
    // show image/video/audio depending on extension
    if (/\.(jpeg|jpg|gif|png|webp)$/i.test(post.media_url)) {
      const img = el('img'); img.src = post.media_url; img.style.maxWidth='100%'; img.style.borderRadius='8px';
      content.appendChild(img);
    } else if (/\.(mp4|webm|ogg)$/i.test(post.media_url)) {
      const vid = el('video'); vid.src = post.media_url; vid.controls = true; vid.style.maxWidth='100%';
      content.appendChild(vid);
    } else {
      const a = el('a'); a.href = post.media_url; a.textContent = 'Download media'; a.target='_blank';
      content.appendChild(a);
    }
    if (post.content) {
      const cap = el('div'); cap.textContent = post.content; cap.style.marginTop='8px';
      content.appendChild(cap);
    }
  } else if (post.type === 'poll') {
    // simple poll render
    const pollDiv = el('div');
    pollDiv.innerHTML = `<div class="muted small">Poll: ${escapeHtml(post.content || '')}</div>`;
    // options are stored as JSON array in post.poll_options
    const options = post.poll_options ? JSON.parse(post.poll_options) : [];
    // fetch votes counts
    const { data: votes } = await s.from('poll_votes').select('*').eq('poll_post_id', post.id);
    const counts = {};
    (votes || []).forEach(v => {
      if (v.selected_option in counts) counts[v.selected_option] += 1; else counts[v.selected_option] = 1;
    });
    // create option list with vote button
    options.forEach(opt => {
      const row = el('div');
      row.style.display='flex'; row.style.justifyContent='space-between'; row.style.alignItems='center';
      row.innerHTML = `<div>${escapeHtml(opt)}</div><div>${counts[opt]||0}</div>`;
      pollDiv.appendChild(row);
    });
    content.appendChild(pollDiv);
  } else {
    // text
    content.textContent = post.content || '';
  }

  main.appendChild(header); main.appendChild(content);

  // actions column
  const actions = el('div','post-actions');
  // heart
  const heart = el('i','fa fa-heart');
  heart.dataset.postId = post.id;
  if (userLiked) heart.classList.add('liked');
  // like count clickable
  const likeCountEl = el('div','like-count');
  likeCountEl.dataset.postId = post.id;
  likeCountEl.textContent = likeCount;

  // if current user's post, show edit/delete for 'mine' tab
  if (post.user_email === loggedInUserEmail) {
    const editBtn = el('button','small'); editBtn.textContent='Edit';
    editBtn.style.marginTop='8px';
    editBtn.addEventListener('click', () => openEditDialog(post));
    const delBtn = el('button','small'); delBtn.textContent='Delete'; delBtn.style.marginTop='6px';
    delBtn.addEventListener('click', async () => {
      if (!confirm('Delete this post?')) return;
      await s.from('posts').delete().eq('id', post.id);
      loadPosts();
    });
    actions.appendChild(editBtn);
    actions.appendChild(delBtn);
  }

  actions.appendChild(heart);
  actions.appendChild(likeCountEl);

  // comments section
  const commentsDiv = el('div','comments');
  if (comments && comments.length>0) {
    comments.forEach(c => {
      const citem = el('div','comment-item');
      citem.textContent = `${c.user_email}: ${c.content} — ${timeToLocal(c.created_at)}`;
      commentsDiv.appendChild(citem);
    });
  }

  // add comment input
  const commentRow = el('div'); commentRow.style.display='flex'; commentRow.style.gap='8px'; commentRow.style.marginTop='8px';
  const commentInput = el('input'); commentInput.placeholder='Write a comment...'; commentInput.style.flex='1';
  const commentBtn = el('button'); commentBtn.textContent='Comment'; commentBtn.className='small';
  commentBtn.addEventListener('click', async () => {
    const text = commentInput.value.trim(); if (!text) return;
    await s.from('comments').insert([{ post_id: post.id, user_email: loggedInUserEmail, content: text, created_at: new Date().toISOString() }]);
    loadPosts();
  });
  commentRow.appendChild(commentInput); commentRow.appendChild(commentBtn);

  main.appendChild(commentsDiv); main.appendChild(commentRow);

  postWrap.appendChild(main); postWrap.appendChild(actions);
  postsArea.appendChild(postWrap);

  // HEART click: toggle like/unlike
  heart.addEventListener('click', async (ev) => {
    ev.stopPropagation();
    const postId = heart.dataset.postId;
    // check existing
    const { data: ex } = await s.from('likes').select('*').eq('post_id', postId).eq('user_email', loggedInUserEmail);
    if (ex && ex.length > 0) {
      // delete
      await s.from('likes').delete().eq('id', ex[0].id);
    } else {
      // insert
      await s.from('likes').insert([{ post_id: postId, user_email: loggedInUserEmail, created_at: new Date().toISOString() }]);
    }
    loadPosts();
  });

  // likeCount click: show who liked when
  likeCountEl.addEventListener('click', async (ev) => {
    ev.stopPropagation();
    const postId = likeCountEl.dataset.postId;
    const { data: who } = await s.from('likes').select('*').eq('post_id', postId).order('created_at', { ascending: true });
    if (!who || who.length === 0) { alert('No likes yet'); return; }
    let msg = 'Liked by:\n\n';
    who.forEach(w => msg += `${w.user_email} at ${timeToLocal(w.created_at)}\n`);
    alert(msg);
  });
}

// Escape helper
function escapeHtml(str){ if(!str) return ''; return String(str).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }

// ---------------- EDIT DIALOG (reuse post dialog) ----------------
function openEditDialog(post){
  openPostDialog();
  postTypeSelect.value = post.type;
  updatePostDialogVisibility();
  if (post.type === 'text') newPostText.value = post.content;
  if (post.type === 'media') {
    newPostText.value = post.content || '';
    // editing media file replacement not implemented for simplicity
  }
  if (post.type === 'poll') {
    newPostPollOptions.value = post.poll_options ? JSON.parse(post.poll_options).join('\n') : '';
    newPostPollExpiry.value = post.poll_expiry ? new Date(post.poll_expiry).toISOString().slice(0,16) : '';
  }
  // override submit handler temporarily
  const once = async () => {
    postError.textContent = '';
    try {
      const payload = await buildPostPayload();
      // update DB
      await s.from('posts').update(payload).eq('id', post.id);
      postDialog.classList.add('hidden');
      loadPosts();
    } catch (err) {
      postError.textContent = err.message || 'Error';
    } finally {
      postSubmit.removeEventListener('click', once);
    }
  };
  postSubmit.addEventListener('click', once);
}

// ---------------- BUILD POST PAYLOAD & SUBMIT ----------------
async function buildPostPayload(){
  const type = postTypeSelect.value;
  if (type === 'text') {
    const txt = newPostText.value.trim();
    if (!txt) throw new Error('Text cannot be empty');
    return { type:'text', content: txt, media_url: null, poll_options: null, poll_expiry: null, edited_at: new Date().toISOString() };
  }
  if (type === 'media') {
    const file = newPostMedia.files && newPostMedia.files[0];
    if (!file) throw new Error('Select a media file');
    const url = await uploadMedia(file);
    if (!url) throw new Error('Upload failed');
    const caption = newPostText.value.trim() || '';
    return { type:'media', content: caption, media_url: url, poll_options: null, poll_expiry: null, edited_at: new Date().toISOString() };
  }
  if (type === 'poll') {
    const opts = newPostPollOptions.value.split('\n').map(s=>s.trim()).filter(Boolean);
    if (opts.length < 1) throw new Error('Add at least one poll option');
    const expiry = newPostPollExpiry.value ? new Date(newPostPollExpiry.value).toISOString() : null;
    const multi = newPostPollMulti.checked;
    return { type:'poll', content: '', media_url: null, poll_options: JSON.stringify(opts), poll_expiry: expiry, poll_multi: multi, edited_at: new Date().toISOString() };
  }
  throw new Error('Invalid type');
}

postSubmit.addEventListener('click', async () => {
  postError.textContent = '';
  try {
    const payload = await buildPostPayload();
    // insert post
    const { error } = await s.from('posts').insert([{ user_email: loggedInUserEmail, ...payload, created_at: new Date().toISOString() }]);
    if (error) throw error;
    postDialog.classList.add('hidden'); // close
    // reset
    newPostText.value = ''; newPostMedia.value = ''; newPostPollOptions.value = ''; newPostPollExpiry.value = ''; newPostPollMulti.checked = false;
    loadPosts();
  } catch (err) {
    postError.textContent = err.message || 'Error creating post';
  }
});

// ---------------- ENHANCEMENTS (likes/comments/polls) ----------------
function setupPostEnhancements(){
  // nothing global here; per-post event handlers are wired on renderPost
}

// ---------------- BOOTSTRAP: Keep session if already logged in ----------------
(async function bootstrap(){
  // attempt to restore session
  try {
    const { data } = await s.auth.getSession();
    if (data && data.session && data.session.user) {
      loggedInUser = data.session.user;
      loggedInUserEmail = loggedInUser.email;
      onLoggedIn();
    } else {
      // show login
      loginScreen.classList.remove('hidden');
      appWrap.classList.add('hidden');
    }
  } catch (err) {
    loginScreen.classList.remove('hidden');
    appWrap.classList.add('hidden');
  }
})();
