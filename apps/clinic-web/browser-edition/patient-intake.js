(() => {
  const form = document.getElementById('patient-intake-form');
  const clinicName = document.getElementById('clinic-name');
  const clinicLogo = document.getElementById('clinic-logo');
  const clinicBrandMark = document.getElementById('clinic-brand-mark');
  const clinicLogoFallback = document.getElementById('clinic-logo-fallback');
  const shell = document.querySelector('.publicIntakeShell');
  const content = document.querySelector('.publicIntakeContent');
  const successCornerDecoration = document.querySelector('.publicIntakeCornerDecoration');
  const successWaves = document.querySelector('.publicIntakeWaves');
  const registrationHero = document.getElementById('patient-intake-hero');
  const message = document.getElementById('form-message');
  const error = document.getElementById('form-error');
  const successConfirmation = document.getElementById('submission-success');
  const savingDialog = document.getElementById('patient-intake-saving-dialog');
  const submitButton = form.querySelector('button[type="submit"]');
  const submitButtonLabel = submitButton.querySelector('span');
  const key = window.location.hash.slice(1);
  const validKey = /^[a-f0-9]{64}$/.test(key);
  let submissionId = null;
  let pendingPatient = null;
  let uncertainSave = false;
  let clinicContextReady = false;
  const apiBase = window.DENTAL_OS_BROWSER_CONFIG && window.DENTAL_OS_BROWSER_CONFIG.apiBaseUrl;

  function setSubmitLabel(text) {
    submitButtonLabel.textContent = text;
  }

  function showError(text) {
    error.textContent = text;
    error.hidden = !text;
  }

  function setMessage(text, state = 'info') {
    message.textContent = text;
    message.dataset.state = state;
    message.hidden = false;
  }

  savingDialog.addEventListener('cancel', (event) => event.preventDefault());

  async function request(path, body) {
    const response = await fetch(new URL(path, apiBase), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
      body: JSON.stringify(body),
    });
    const result = await response.json().catch(() => null);
    if (!response.ok) {
      const detail = result && result.error && typeof result.error.message === 'string' ? result.error.message : 'The form could not be saved. Please try again.';
      const failure = new Error(detail);
      failure.status = response.status;
      throw failure;
    }
    return result;
  }

  async function loadClinicLogo() {
    try {
      const response = await fetch(new URL('/v1/public/patient-intakes/clinic-logo', apiBase), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'image/png, image/jpeg, image/webp' },
        cache: 'no-store',
        referrerPolicy: 'no-referrer',
        body: JSON.stringify({ publicKey: key }),
      });
      if (!response.ok || response.status === 204) return;
      const mimeType = response.headers.get('content-type');
      if (!['image/png', 'image/jpeg', 'image/webp'].includes(mimeType)) return;
      const image = await response.blob();
      if (!image.size || image.size > 2_000_000) return;
      const objectUrl = URL.createObjectURL(image);
      clinicLogo.addEventListener('error', () => {
        URL.revokeObjectURL(objectUrl);
        clinicLogo.hidden = true;
        clinicBrandMark.hidden = false;
        clinicLogoFallback.hidden = true;
      }, { once: true });
      clinicLogo.addEventListener('load', () => {
        URL.revokeObjectURL(objectUrl);
        clinicBrandMark.hidden = true;
        clinicLogoFallback.hidden = true;
      }, { once: true });
      clinicLogo.src = objectUrl;
      clinicLogo.hidden = false;
      clinicLogoFallback.hidden = true;
    } catch {
      // The logo is optional; the clinic name and initial remain as a fallback.
    }
  }

  async function openClinicForm() {
    if (!validKey || !apiBase) throw new Error('This clinic intake link is invalid or unavailable.');
    form.setAttribute('aria-busy', 'true');
    submitButton.disabled = true;
    setSubmitLabel('Checking clinic…');
    const result = await request('/v1/public/patient-intakes/context', { publicKey: key });
    if (!result || !result.clinic || typeof result.clinic.displayName !== 'string') throw new Error('This clinic intake form could not be opened.');
    clinicName.textContent = result.clinic.displayName;
    clinicLogoFallback.textContent = Array.from(result.clinic.displayName.trim())[0]?.toLocaleUpperCase() || 'C';
    clinicBrandMark.hidden = false;
    clinicLogoFallback.hidden = true;
    clinicContextReady = true;
    message.hidden = true;
    form.removeAttribute('aria-busy');
    submitButton.disabled = false;
    setSubmitLabel('Submit Details');
    void loadClinicLogo();
  }

  form.addEventListener('input', () => {
    if (!uncertainSave) { submissionId = null; pendingPatient = null; }
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!clinicContextReady || submitButton.disabled || !form.reportValidity()) return;
    showError('');
    const data = new FormData(form);
    const patient = pendingPatient || {
      fullName: String(data.get('fullName') || '').trim(),
      phone: String(data.get('phone') || '').trim() || null,
      ageYears: Number(data.get('ageYears')),
      sex: String(data.get('sex') || 'male'),
      address: String(data.get('address') || '').trim() || null,
      emergencyContactName: String(data.get('emergencyContactName') || '').trim() || null,
      emergencyContactRelation: String(data.get('emergencyContactRelation') || '').trim() || null,
      emergencyContactPhone: String(data.get('emergencyContactPhone') || '').trim() || null,
    };
    if (!submissionId) submissionId = crypto.randomUUID();
    pendingPatient = patient;
    submitButton.disabled = true;
    setSubmitLabel('Saving…');
    form.setAttribute('aria-busy', 'true');
    if (!savingDialog.open) savingDialog.showModal();
    try {
      await request('/v1/public/patient-intakes', { publicKey: key, submissionId, patient });
      form.reset();
      form.querySelectorAll('input, select').forEach((field) => { field.disabled = false; });
      uncertainSave = false;
      submissionId = null;
      pendingPatient = null;
      if (savingDialog.open) savingDialog.close();
      message.hidden = true;
      registrationHero.hidden = true;
      error.hidden = true;
      form.hidden = true;
      successCornerDecoration.hidden = false;
      successWaves.hidden = false;
      shell.dataset.state = 'success';
      content.dataset.state = 'success';
      document.title = 'Registration complete';
      successConfirmation.hidden = false;
      successConfirmation.focus({ preventScroll: true });
    } catch (cause) {
      if (savingDialog.open) savingDialog.close();
      showError(cause instanceof Error ? cause.message : 'The form could not be saved. Please try again.');
      if (!(cause && cause.status >= 400 && cause.status < 500)) {
        uncertainSave = true;
        form.querySelectorAll('input, select').forEach((field) => { field.disabled = true; });
        setMessage('We could not confirm whether your details reached the clinic. Retry the same submission to check safely.', 'error');
      } else {
        uncertainSave = false;
        form.querySelectorAll('input, select').forEach((field) => { field.disabled = false; });
        submissionId = null;
        pendingPatient = null;
        setMessage('Please review your details and try again.', 'info');
      }
    } finally {
      form.removeAttribute('aria-busy');
      submitButton.disabled = false;
      setSubmitLabel(uncertainSave ? 'Retry same submission' : 'Submit Details');
    }
  });

  void openClinicForm().catch((cause) => {
    form.removeAttribute('aria-busy');
    submitButton.disabled = true;
    setSubmitLabel('Submit Details');
    if (!validKey || !apiBase || (cause && cause.status >= 400 && cause.status < 500)) {
      form.hidden = true;
      setMessage('This clinic intake form is unavailable.', 'error');
      return;
    }
    setMessage('We could not verify this clinic right now. Your details are still here; reload the page to try again.', 'error');
  });
})();
