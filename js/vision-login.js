(() => {
  const form = document.getElementById('visionLoginForm');
  const login = document.getElementById('visionLogin');
  const home = document.getElementById('visionHome');
  const email = document.getElementById('visionEmail');
  const password = document.getElementById('visionPassword');
  const button = document.getElementById('visionLoginButton');
  const status = document.getElementById('visionLoginStatus');
  const logout = document.getElementById('visionLogout');

  if (!window.supabase || !window.APP_CONFIG?.supabase) {
    status.textContent = 'Não foi possível carregar o login. Atualize a página para tentar novamente.';
    return;
  }

  const { url, publishableKey } = window.APP_CONFIG.supabase;
  const client = window.supabase.createClient(url, publishableKey);

  function abrirVision() {
    const destino = new URL(location.href).searchParams.get('epi');
    if (destino !== null) {
      const epi = new URL('./epis/index.html', location.href);
      epi.hash = destino;
      location.replace(epi.href);
      return;
    }
    form.reset();
    login.hidden = true;
    home.hidden = false;
  }

  function mostrarLogin() {
    home.hidden = true;
    login.hidden = false;
    logout.disabled = false;
    button.disabled = false;
    status.textContent = '';
  }

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (button.disabled) return;
    button.disabled = true;
    status.textContent = 'Entrando…';
    try {
      const { data, error } = await client.auth.signInWithPassword({
        email: email.value.trim(),
        password: password.value
      });
      if (error || !data.session) {
        status.textContent = 'Não foi possível entrar. Confira o e-mail e a senha.';
        return;
      }
      password.value = '';
      abrirVision();
    } catch {
      status.textContent = 'Não foi possível acessar o login. Tente novamente.';
    } finally {
      button.disabled = false;
    }
  });

  logout.addEventListener('click', async () => {
    logout.disabled = true;
    try {
      const { error } = await client.auth.signOut({ scope: 'local' });
      if (error) throw error;
      mostrarLogin();
    } catch {
      logout.disabled = false;
      alert('Não foi possível encerrar a sessão.');
    }
  });

  client.auth.onAuthStateChange(event => {
    if (event === 'SIGNED_OUT') mostrarLogin();
    if (event === 'SIGNED_IN' && !button.disabled) abrirVision();
  });

  async function verificarSessao() {
    try {
      const { data: { session }, error } = await client.auth.getSession();
      if (error) throw error;
      if (session) abrirVision();
      else mostrarLogin();
    } catch {
      mostrarLogin();
      status.textContent = 'Não foi possível verificar a sessão. Entre novamente.';
    }
  }

  window.addEventListener('pageshow', event => {
    if (event.persisted) verificarSessao();
  });
  verificarSessao();
})();
