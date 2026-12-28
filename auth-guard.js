async function requireRole(allowedRoles, onAuthorized, portalName = '') {
  await db.auth.signOut({ scope: 'local' }).catch(() => {});
  showLoginScreen(allowedRoles, onAuthorized, '', portalName);
}

function showLoginScreen(allowedRoles, onAuthorized, notice = '', portalName = '') {
  const gate = document.getElementById('auth-gate');
  const panel = document.getElementById('panel-content');
  if (panel) panel.style.display = 'none';
  if (!gate) return;

  gate.style.display = 'block';

  const resolvedPortal =
    portalName ||
    (allowedRoles.length === 1 && allowedRoles[0] === 'admin' ? 'Admin' : 'Staff');

  gate.innerHTML = `
    <div class="panel-card auth-box">
      <h2>${resolvedPortal} Sign In</h2>
      ${notice ? `<p style="color:#b91c1c;margin-bottom:10px;font-size:0.9rem;">${notice}</p>` : ''}
      <form id="portal-login-form" class="panel-form">
        <input type="email" id="portal-email" placeholder="Work Email" autocomplete="off" required>
        <input type="password" id="portal-password" placeholder="Password" autocomplete="current-password" required>
        <button type="submit" class="primary-btn">Sign In</button>
      </form>
    </div>
  `;

  document.getElementById('portal-login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('portal-email').value.trim();
    const password = document.getElementById('portal-password').value;

    const { data: signInData, error: signInError } = await db.auth.signInWithPassword({
      email,
      password
    });

    if (signInError || !signInData?.session) {
      showLoginScreen(
        allowedRoles,
        onAuthorized,
        signInError?.message || 'Invalid email or password.',
        resolvedPortal
      );
      return;
    }

    const userId = signInData.session.user.id;
    const { data: profile, error: profileError } = await db
      .from('profiles')
      .select('role')
      .eq('id', userId)
      .maybeSingle();

    if (profileError) {
      await db.auth.signOut({ scope: 'local' }).catch(() => {});
      showLoginScreen(
        allowedRoles,
        onAuthorized,
        `Could not verify role (${profileError.message}).`,
        resolvedPortal
      );
      return;
    }

    const role = (profile?.role || '').trim().toLowerCase();
    if (!allowedRoles.includes(role)) {
      await db.auth.signOut({ scope: 'local' }).catch(() => {});
      showLoginScreen(
        allowedRoles,
        onAuthorized,
        `Signed in as ${email}, but role is "${role || 'none'}".`,
        resolvedPortal
      );
      return;
    }

    gate.innerHTML = '';
    gate.style.display = 'none';
    if (panel) panel.style.display = 'block';
    onAuthorized(email, role);
  });
}

async function signOutPortal() {
  await db.auth.signOut({ scope: 'local' }).catch(() => {});
  location.replace(location.pathname);
}

window.addEventListener('pagehide', () => {
  db.auth.signOut({ scope: 'local' }).catch(() => {});
});
