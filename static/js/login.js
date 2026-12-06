const loginForm = document.getElementById('login-form');
const registerForm = document.getElementById('register-form');
const tabLogin = document.getElementById('tab-login');
const tabRegister = document.getElementById('tab-register');

function showTab(which) {
  const isLogin = which === 'login';
  loginForm.hidden = !isLogin;
  registerForm.hidden = isLogin;
  tabLogin.classList.toggle('on', isLogin);
  tabRegister.classList.toggle('on', !isLogin);
}
tabLogin.onclick = () => showTab('login');
tabRegister.onclick = () => showTab('register');

function goHome(user) {
  location.href = user.role === 'librarian' ? '/librarian' : '/hall';
}

loginForm.onsubmit = async (e) => {
  e.preventDefault();
  const msg = document.getElementById('l-msg');
  msg.textContent = '';
  try {
    const user = await api('/login', { method: 'POST', body: {
      role: document.getElementById('l-role').value,
      email: document.getElementById('l-email').value,
      password: document.getElementById('l-pass').value,
    }});
    goHome(user);
  } catch (err) {
    msg.textContent = err.message;
  }
};

registerForm.onsubmit = async (e) => {
  e.preventDefault();
  const msg = document.getElementById('r-msg');
  msg.textContent = '';
  try {
    const user = await api('/register', { method: 'POST', body: {
      full_name: document.getElementById('r-name').value,
      email: document.getElementById('r-email').value,
      password: document.getElementById('r-pass').value,
      phone: document.getElementById('r-phone').value,
    }});
    goHome(user);
  } catch (err) {
    msg.textContent = err.message;
  }
};
