(function () {
  'use strict';
  const $ = (selector) => document.querySelector(selector);
  const status = (message, error = false) => {
    const element = $('#status');
    element.textContent = message;
    element.classList.toggle('error', error);
  };
  const form = $('#email-form');
  const button = $('#send');
  const modeHelp = $('#mode-help');
  const signedInPanel = $('#signed-in');
  const enabled = window.NexusAccounts && NexusAccounts.configured();

  $('#setup-warning').hidden = !!enabled;
  $('#config-pill').textContent = enabled ? 'Secure email access' : 'Account access unavailable';
  form.hidden = !enabled;

  function updateMode() {
    const registering = $('input[name="mode"]:checked')?.value === 'register';
    modeHelp.textContent = registering
      ? 'New here? Register with your email. Your account will be available after you use the secure confirmation link.'
      : 'Already registered? Enter your email to receive a secure sign-in link.';
    button.textContent = registering ? 'Create account with email' : 'Send secure sign-in link';
    $('#email-help').hidden = true;
    status('');
  }

  if (!enabled) {
    status('Account access is currently unavailable. You can use the public research tools without signing in.');
    return;
  }
  document.querySelectorAll('input[name="mode"]').forEach((input) => input.addEventListener('change', updateMode));
  updateMode();

  NexusAccounts.currentUser().then((user) => {
    if (!user) return;
    signedInPanel.hidden = false;
    form.hidden = true;
    status('Signed in as ' + (user.email || 'your research account') + '.');
  }).catch(() => {
    // Login requests remain available if existing session validation is unavailable.
  });

  $('#sign-out-here').addEventListener('click', async () => {
    try {
      await NexusAccounts.signOut();
      signedInPanel.hidden = true;
      form.hidden = false;
      updateMode();
      status('Signed out. You can sign in again using your email.');
    } catch {
      status('Unable to sign out. Please retry.', true);
    }
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (button.disabled || !form.reportValidity()) return;
    const email = $('#email').value.trim();
    const registering = $('input[name="mode"]:checked')?.value === 'register';
    button.disabled = true;
    $('#email-help').hidden = true;
    status('Requesting your secure email link…');
    try {
      await NexusAccounts.sendEmailLink(email, registering);
      $('#email-help').hidden = false;
      status('If this address is eligible, you will receive an email with the next step. Check your inbox and spam folder.');
    } catch (error) {
      const message = String(error?.message || '');
      if (/email.address.not.authorized|email_address_not_authorized/i.test(message)) {
        status('Email delivery is not enabled for this address. Please contact RNA BioSolutions for account access.', true);
      } else if (/rate.limit|too.many.requests|429/i.test(message)) {
        status('Too many email requests. Please try again later.', true);
      } else if (/redirect|url.not.allowed|not.allowed/i.test(message)) {
        status('The secure sign-in redirect needs configuration. Please contact website support.', true);
      } else {
        status('The sign-in link could not be requested. Please try again later.', true);
      }
      console.warn('Account link request could not be completed.');
    } finally {
      button.disabled = false;
      button.textContent = registering ? 'Create account with email' : 'Send secure sign-in link';
    }
  });
})();
