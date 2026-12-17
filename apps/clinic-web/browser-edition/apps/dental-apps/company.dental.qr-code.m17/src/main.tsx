import { useCallback, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Check, Copy, Download, RefreshCw, Smartphone } from 'lucide-react';
import QRCode from 'qrcode';
import { StandardPageScroll } from '../../../../packages/dental-ui/src/shared/ui/StandardPageScroll';
import { connectBrowserRuntime, type BrowserAppBridge } from '../../../clinic-app-runtime/runtimeBridge';
import './styles.css';

const APP_ID = 'qr-code';
const browserRuntime = connectBrowserRuntime();
type ClinicLink = { publicKey: string; clinicName: string };
type LinkResponse = { link: ClinicLink };
type LinkCommand = { execute: () => Promise<LinkResponse> };
const isLinkResponse = (value: unknown): value is LinkResponse => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const link = (value as { link?: unknown }).link;
  return !!link && typeof link === 'object' && !Array.isArray(link)
    && typeof (link as ClinicLink).publicKey === 'string' && /^[a-f0-9]{64}$/i.test((link as ClinicLink).publicKey)
    && typeof (link as ClinicLink).clinicName === 'string';
};

function roundedRect(context: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, radius: number) {
  const r = Math.min(radius, width / 2, height / 2);
  context.beginPath();
  context.moveTo(x + r, y);
  context.lineTo(x + width - r, y);
  context.quadraticCurveTo(x + width, y, x + width, y + r);
  context.lineTo(x + width, y + height - r);
  context.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  context.lineTo(x + r, y + height);
  context.quadraticCurveTo(x, y + height, x, y + height - r);
  context.lineTo(x, y + r);
  context.quadraticCurveTo(x, y, x + r, y);
  context.closePath();
}

function wrapText(context: CanvasRenderingContext2D, value: string, maxWidth: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of value.split(/\s+/).filter(Boolean)) {
    const candidate = line ? `${line} ${word}` : word;
    if (context.measureText(candidate).width <= maxWidth) {
      line = candidate;
      continue;
    }
    if (line) lines.push(line);
    if (context.measureText(word).width <= maxWidth) {
      line = word;
      continue;
    }
    let chunk = '';
    for (const character of word) {
      if (chunk && context.measureText(chunk + character).width > maxWidth) {
        lines.push(chunk);
        chunk = character;
      } else chunk += character;
    }
    line = chunk;
  }
  if (line) lines.push(line);
  return lines;
}

function drawWrappedText(context: CanvasRenderingContext2D, value: string, x: number, y: number, maxWidth: number, lineHeight: number): number {
  const lines = wrapText(context, value, maxWidth);
  lines.forEach((line, index) => context.fillText(line, x, y + index * lineHeight));
  return y + lines.length * lineHeight;
}

function drawFittedText(context: CanvasRenderingContext2D, value: string, x: number, y: number,
  maxWidth: number, weight: number, startSize: number, minSize: number, family = 'system-ui, sans-serif') {
  let size = startSize;
  context.font = `${weight} ${size}px ${family}`;
  while (size > minSize && context.measureText(value).width > maxWidth) {
    size -= 2;
    context.font = `${weight} ${size}px ${family}`;
  }
  context.fillText(value, x, y);
}

function drawToothMark(context: CanvasRenderingContext2D, x: number, y: number, size: number) {
  context.save();
  context.strokeStyle = '#087e93';
  context.lineWidth = Math.max(6, size * .055);
  context.lineCap = 'round';
  context.lineJoin = 'round';
  context.beginPath();
  context.moveTo(x + size * .2, y + size * .18);
  context.bezierCurveTo(x + size * .02, y + size * .04, x + size * .02, y + size * .42, x + size * .2, y + size * .66);
  context.bezierCurveTo(x + size * .31, y + size * .82, x + size * .34, y + size * .54, x + size * .49, y + size * .54);
  context.bezierCurveTo(x + size * .64, y + size * .54, x + size * .68, y + size * .82, x + size * .79, y + size * .66);
  context.bezierCurveTo(x + size * .97, y + size * .42, x + size * .97, y + size * .04, x + size * .79, y + size * .18);
  context.bezierCurveTo(x + size * .63, y + size * .3, x + size * .58, y + size * .16, x + size * .49, y + size * .16);
  context.bezierCurveTo(x + size * .4, y + size * .16, x + size * .35, y + size * .3, x + size * .2, y + size * .18);
  context.stroke();
  context.lineWidth = Math.max(5, size * .045);
  context.beginPath();
  context.moveTo(x + size * .91, y + size * .02); context.lineTo(x + size * .96, y - size * .11);
  context.moveTo(x + size * 1.05, y + size * .1); context.lineTo(x + size * 1.18, y + size * .02);
  context.moveTo(x + size * 1.07, y + size * .25); context.lineTo(x + size * 1.22, y + size * .25);
  context.stroke();
  context.restore();
}

function drawClinicLogo(context: CanvasRenderingContext2D, logo: ImageBitmap | null, clinicName: string,
  x: number, y: number, size: number) {
  roundedRect(context, x, y, size, size, 26);
  context.fillStyle = '#ffffff';
  context.fill();
  context.strokeStyle = '#9bd5db';
  context.lineWidth = 3;
  context.stroke();
  context.save();
  roundedRect(context, x + 8, y + 8, size - 16, size - 16, 20);
  context.clip();
  if (logo) {
    context.fillStyle = '#ffffff';
    context.fillRect(x + 8, y + 8, size - 16, size - 16);
    const scale = Math.min((size - 28) / logo.width, (size - 28) / logo.height);
    const width = logo.width * scale;
    const height = logo.height * scale;
    context.drawImage(logo, x + (size - width) / 2, y + (size - height) / 2, width, height);
  } else {
    context.fillStyle = '#087e93';
    context.fillRect(x + 8, y + 8, size - 16, size - 16);
    context.fillStyle = '#ffffff';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.font = '800 50px system-ui, sans-serif';
    context.fillText(Array.from(clinicName.trim())[0]?.toLocaleUpperCase() || 'C', x + size / 2, y + size / 2);
  }
  context.restore();
}

async function loadClinicLogo(bridge: BrowserAppBridge): Promise<{ image: ImageBitmap | null; previewUrl: string }> {
  try {
    const result = await bridge.mediaRequest<{ status: number; contentType: string; body: Uint8Array }>(
      'clinic.media.read', { kind: 'clinic_logo' });
    if (result.status !== 200 || !['image/png', 'image/jpeg', 'image/webp'].includes(result.contentType)
      || !(result.body instanceof Uint8Array) || result.body.byteLength < 1 || result.body.byteLength > 2_000_000) {
      return { image: null, previewUrl: '' };
    }
    const bytes = result.body.buffer.slice(result.body.byteOffset, result.body.byteOffset + result.body.byteLength) as ArrayBuffer;
    const blob = new Blob([bytes], { type: result.contentType });
    const image = await createImageBitmap(blob);
    return { image, previewUrl: URL.createObjectURL(blob) };
  } catch {
    // Clinic branding is optional; QR generation remains available with an initials mark.
    return { image: null, previewUrl: '' };
  }
}

async function createFlyer(qrDataUrl: string, clinicName: string, formUrl: string, clinicLogo: ImageBitmap | null): Promise<Blob> {
  const qr = new Image();
  qr.src = qrDataUrl;
  await new Promise<void>((resolve, reject) => {
    qr.onload = () => resolve();
    qr.onerror = () => reject(new Error('The QR flyer image could not be prepared.'));
  });

  const canvas = document.createElement('canvas');
  canvas.width = 1200;
  canvas.height = 1800;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Your browser could not prepare the QR flyer image.');

  context.fillStyle = '#fffefa';
  context.fillRect(0, 0, canvas.width, canvas.height);
  const wash = context.createLinearGradient(0, 0, 1200, 1800);
  wash.addColorStop(0, '#fffefa'); wash.addColorStop(.65, '#ffffff'); wash.addColorStop(1, '#f8fffe');
  context.fillStyle = wash;
  context.fillRect(0, 0, canvas.width, canvas.height);

  context.fillStyle = '#dff4f1';
  context.beginPath(); context.arc(-80, 740, 190, 0, Math.PI * 2); context.fill();
  context.beginPath(); context.arc(1260, 1120, 235, 0, Math.PI * 2); context.fill();

  context.save();
  context.beginPath();
  context.moveTo(630, 0); context.lineTo(1200, 0); context.lineTo(1200, 220);
  context.quadraticCurveTo(1010, 205, 885, 145); context.quadraticCurveTo(755, 82, 630, 0);
  context.closePath(); context.fillStyle = '#d1efeb'; context.fill();
  context.beginPath();
  context.moveTo(770, 0); context.lineTo(1200, 0); context.lineTo(1200, 175);
  context.quadraticCurveTo(1000, 148, 905, 82); context.lineTo(770, 0);
  context.closePath(); context.fillStyle = '#0e9aa2'; context.fill();
  context.beginPath();
  context.moveTo(920, 0); context.lineTo(1200, 0); context.lineTo(1200, 140);
  context.quadraticCurveTo(1060, 116, 995, 70); context.closePath(); context.fillStyle = '#006b79'; context.fill();
  context.restore();

  context.save();
  context.beginPath();
  context.moveTo(0, 1650); context.quadraticCurveTo(270, 1615, 500, 1690);
  context.quadraticCurveTo(850, 1805, 1200, 1635); context.lineTo(1200, 1800); context.lineTo(0, 1800);
  context.closePath(); context.fillStyle = '#bfe9e5'; context.fill();
  context.beginPath();
  context.moveTo(0, 1690); context.quadraticCurveTo(285, 1652, 530, 1720);
  context.quadraticCurveTo(890, 1828, 1200, 1680); context.lineTo(1200, 1800); context.lineTo(0, 1800);
  context.closePath(); context.fillStyle = '#087e93'; context.fill();
  context.beginPath();
  context.moveTo(0, 1742); context.quadraticCurveTo(250, 1708, 515, 1765);
  context.quadraticCurveTo(870, 1840, 1200, 1725); context.lineTo(1200, 1800); context.lineTo(0, 1800);
  context.closePath(); context.fillStyle = '#0e9aa2'; context.fill();
  context.restore();

  drawClinicLogo(context, clinicLogo, clinicName, 88, 82, 132);
  context.strokeStyle = '#9bd5db'; context.lineWidth = 4;
  context.beginPath(); context.moveTo(250, 91); context.lineTo(250, 205); context.stroke();
  context.textAlign = 'left';
  context.textBaseline = 'alphabetic';
  context.fillStyle = '#087e93'; context.font = '800 18px system-ui, sans-serif';
  context.fillText('PATIENT REGISTRATION', 282, 120);
  context.fillStyle = '#075b6b';
  drawFittedText(context, clinicName, 282, 177, 825, 750, 48, 28);

  context.textAlign = 'center';
  context.fillStyle = '#075568';
  drawFittedText(context, 'YOUR FIRST STEP TO A', 600, 345, 1020, 850, 76, 60);
  context.fillStyle = '#0c8996';
  drawFittedText(context, 'HEALTHIER SMILE', 600, 455, 1060, 850, 106, 72);
  drawToothMark(context, 984, 245, 90);
  context.strokeStyle = '#0e9aa2'; context.lineWidth = 9; context.lineCap = 'round';
  context.beginPath(); context.moveTo(375, 493); context.quadraticCurveTo(600, 580, 825, 493); context.stroke();

  roundedRect(context, 120, 548, 960, 148, 28);
  const instructionFill = context.createLinearGradient(120, 548, 1080, 696);
  instructionFill.addColorStop(0, '#dff3f0'); instructionFill.addColorStop(1, '#d1eeeb');
  context.fillStyle = instructionFill; context.fill();
  context.fillStyle = '#075568'; context.font = '700 43px system-ui, sans-serif';
  context.textAlign = 'center';
  drawWrappedText(context, 'Scan the QR code to complete your patient registration form.', 600, 605, 860, 54);

  roundedRect(context, 312, 748, 576, 576, 34);
  context.fillStyle = '#ffffff'; context.fill();
  context.strokeStyle = '#0b8792'; context.lineWidth = 10; context.stroke();
  context.drawImage(qr, 340, 776, 520, 520);

  context.fillStyle = '#087e93'; context.font = '800 18px system-ui, sans-serif';
  context.textAlign = 'left'; context.fillText('CLINIC FORM LINK', 112, 1363);
  context.fillStyle = '#173448'; context.font = '500 18px system-ui, sans-serif';
  drawWrappedText(context, formUrl, 112, 1394, 976, 24);

  roundedRect(context, 74, 1460, 1052, 108, 28);
  const actionFill = context.createLinearGradient(74, 1460, 1126, 1568);
  actionFill.addColorStop(0, '#087e93'); actionFill.addColorStop(1, '#075c6b');
  context.fillStyle = actionFill; context.fill();
  context.fillStyle = '#ffffff'; context.textAlign = 'center'; context.textBaseline = 'middle';
  drawFittedText(context, 'OPEN YOUR CAMERA  ·  SCAN  ·  FILL OUT THE FORM', 600, 1514, 980, 800, 35, 25);

  context.textAlign = 'center';
  context.textBaseline = 'alphabetic'; context.fillStyle = '#075568'; context.font = 'italic 500 30px system-ui, sans-serif';
  drawFittedText(context, `Thank you for choosing ${clinicName}.`, 600, 1630, 980, 500, 30, 21, 'system-ui, sans-serif');

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('The QR flyer image could not be created.'));
    }, 'image/png');
  });
}

function safeFileName(value: string): string {
  const slug = value.toLocaleLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48);
  return slug || 'clinic';
}

function QrCodeApp() {
  const client = useRef<BrowserAppBridge | null>(null);
  const linkCommand = useRef<LinkCommand | null>(null);
  const loadLock = useRef(false);
  const linkInput = useRef<HTMLInputElement>(null);
  const clinicLogoUrlRef = useRef('');
  const flyerPreviewUrlRef = useRef('');
  const [ready, setReady] = useState(false);
  const [clinicName, setClinicName] = useState('');
  const [link, setLink] = useState('');
  const [clinicLogoUrl, setClinicLogoUrl] = useState('');
  const [flyer, setFlyer] = useState<Blob | null>(null);
  const [flyerPreviewUrl, setFlyerPreviewUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [flyerNotice, setFlyerNotice] = useState('');
  const [flyerError, setFlyerError] = useState('');

  const load = useCallback(async () => {
    const bridge = client.current;
    if (!bridge || loadLock.current) return;
    loadLock.current = true;
    setLoading(true); setError(''); setNotice('');
    try {
      const operationId = crypto.randomUUID();
      const command = linkCommand.current ?? {
        execute: async () => {
          const response = await bridge.request('POST', '/v1/clinic/patient-intake-link', '{}', operationId);
          if (response.status < 200 || response.status >= 300) {
            const detail = response.body && typeof response.body === 'object' && 'error' in response.body
              && response.body.error && typeof response.body.error === 'object' && 'message' in response.body.error
              ? String(response.body.error.message) : 'The clinic intake link could not be loaded.';
            throw new Error(detail);
          }
          if (!isLinkResponse(response.body)) throw new Error('The clinic returned an invalid intake link.');
          return response.body;
        },
      };
      linkCommand.current = command;
      const result = await command.execute();
      linkCommand.current = null;
      const url = new URL('/patient-intake.html', window.location.origin);
      url.hash = result.link.publicKey;
      const code = await QRCode.toDataURL(url.href, { errorCorrectionLevel: 'M', margin: 4, width: 520, color: { dark: '#102f40', light: '#ffffff' } });
      const logo = await loadClinicLogo(bridge);
      let logoPreviewKept = false;
      try {
        const flyerImage = await createFlyer(code, result.link.clinicName, url.href, logo.image);
        const previewUrl = URL.createObjectURL(flyerImage);
        if (clinicLogoUrlRef.current) URL.revokeObjectURL(clinicLogoUrlRef.current);
        if (flyerPreviewUrlRef.current) URL.revokeObjectURL(flyerPreviewUrlRef.current);
        clinicLogoUrlRef.current = logo.previewUrl;
        flyerPreviewUrlRef.current = previewUrl;
        logoPreviewKept = true;
        setClinicName(result.link.clinicName);
        setLink(url.href);
        setClinicLogoUrl(logo.previewUrl);
        setFlyer(flyerImage);
        setFlyerPreviewUrl(previewUrl);
        setFlyerNotice('');
        setFlyerError('');
      } finally {
        logo.image?.close();
        if (!logoPreviewKept && logo.previewUrl) URL.revokeObjectURL(logo.previewUrl);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The clinic intake link could not be loaded.');
    } finally { loadLock.current = false; setLoading(false); }
  }, []);

  const copyLink = useCallback(async () => {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      setNotice('Clinic form link copied.');
    } catch {
      const input = linkInput.current;
      if (input) {
        input.focus();
        input.select();
        const copied = document.execCommand('copy');
        input.setSelectionRange(0, 0);
        setNotice(copied ? 'Clinic form link copied.' : 'Select the link and copy it from your browser.');
      } else setNotice('Select the link and copy it from your browser.');
    }
  }, [link]);

  const downloadFlyer = useCallback(async () => {
    const bridge = client.current;
    if (!bridge || !flyer || downloading) return;
    setDownloading(true);
    setFlyerNotice('');
    setFlyerError('');
    try {
      const result = await bridge.downloadQrFlyer(flyer, `${safeFileName(clinicName)}-patient-intake-flyer.png`);
      setFlyerNotice(result.delivery === 'download_started'
        ? 'Download started. Check your browser downloads.'
        : 'Flyer preview opened. Use Download PNG or right-click the image to save it.');
    } catch (cause) {
      setFlyerError(cause instanceof Error ? cause.message : 'The QR flyer could not be downloaded. Please try again.');
    } finally {
      setDownloading(false);
    }
  }, [clinicName, downloading, flyer]);

  useEffect(() => {
    let active = true;
    void browserRuntime.then((bridge) => {
      if (!active) return;
      if (!bridge.context.capabilities.includes('patient_record.access')) throw new Error('Your clinic role cannot open QR Code.');
      client.current = bridge;
      setClinicName(bridge.context.clinicDisplayName);
      setReady(true);
    }).catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : 'QR Code could not be opened.'); });
    return () => {
      active = false;
      client.current = null;
      linkCommand.current = null;
    };
  }, []);

  useEffect(() => () => {
    if (clinicLogoUrlRef.current) URL.revokeObjectURL(clinicLogoUrlRef.current);
    if (flyerPreviewUrlRef.current) URL.revokeObjectURL(flyerPreviewUrlRef.current);
  }, []);

  useEffect(() => { if (ready) void load(); }, [load, ready]);

  return <main className="qrWorkspace" data-dental-os-app={APP_ID} data-sajilo-standard-page="">
    <StandardPageScroll contentClassName="qrPageScrollContent">
    <div className="qrPage">
      <header className="qrHeader">
        <div className="qrHeaderLead">
          <span className="qrHeaderIcon" aria-hidden="true"><Smartphone size={21} /></span>
          <div>
            <p className="qrEyebrow">FRONT DESK · PATIENT INTAKE</p>
            <h1>Patient intake link</h1>
            <p>Share one clinic link so patients can send their basic details before reception creates their record.</p>
          </div>
        </div>
        <button className="qrRefresh" type="button" onClick={() => void load()} disabled={!ready || loading}>
          <RefreshCw size={15} className={loading ? 'qrSpin' : ''} /> {loading ? 'Refreshing…' : 'Refresh link'}
        </button>
      </header>

      {error && <div className="qrError" role="alert"><strong>Could not load the clinic link</strong><span>{error}</span></div>}
      {!ready && !error && <p className="qrLoading" role="status">Opening QR Code…</p>}
      {ready && !link && !error && <p className="qrLoading" role="status">Loading the clinic intake link…</p>}

      {!!link && <section className="qrPanel" aria-label="Clinic patient intake sharing tools">
        <div className="qrDetails">
          <div className="qrClinicIdentity">
            <span className={`qrClinicMark${clinicLogoUrl ? ' qrClinicMarkHasLogo' : ''}`} aria-hidden="true">
              {clinicLogoUrl ? <img src={clinicLogoUrl} alt="" /> : Array.from(clinicName.trim())[0]?.toLocaleUpperCase() || 'C'}
            </span>
            <div><span className="qrLabel">YOUR CLINIC</span><h2>{clinicName}</h2></div>
          </div>

          <div className="qrSteps" aria-label="How patient intake works">
            <div><span>1</span><p><strong>Share the link or flyer</strong><small>Place the QR at reception or send the link to a patient.</small></p></div>
            <div><span>2</span><p><strong>Patient completes the form</strong><small>They send their basic information to your clinic.</small></p></div>
            <div><span>3</span><p><strong>Reception reviews and saves</strong><small>Verify details and complete the clinical record in Patient Record.</small></p></div>
          </div>

          <div className="qrLinkField">
            <label className="qrLabel" htmlFor="patient-intake-url">CLINIC FORM LINK</label>
            <div className="qrLinkRow">
              <input ref={linkInput} id="patient-intake-url" value={link} readOnly onFocus={(event) => event.currentTarget.select()} />
              <button type="button" className="qrCopy" onClick={() => void copyLink()}>
                {notice === 'Clinic form link copied.' ? <Check size={16} /> : <Copy size={16} />}
                {notice === 'Clinic form link copied.' ? 'Copied' : 'Copy link'}
              </button>
            </div>
            <p className="qrHint">Anyone with this link can submit an intake for {clinicName}. Submissions remain pending until clinic staff review them.</p>
            {notice && <p className="qrNotice" role="status">{notice}</p>}
          </div>
        </div>

        <aside className="qrFlyerCard" aria-label="Patient intake QR flyer">
          <div className="qrPosterFrame"><img src={flyerPreviewUrl} alt={`Preview of the ${clinicName} patient registration poster with its scannable QR code`} /></div>
          <h3>Patient registration poster</h3>
          <p>Print or share this clinic-branded poster so patients can scan and complete their registration form.</p>
          <button className="qrDownload" type="button" onClick={() => void downloadFlyer()}
            disabled={!flyer || loading || downloading}>
            <Download size={17} /> {downloading ? 'Preparing flyer…' : 'Download QR flyer (PNG)'}
          </button>
          {flyerNotice && <p className="qrDownloadFeedback" role="status">{flyerNotice}</p>}
          {flyerError && <p className="qrDownloadFeedback qrDownloadError" role="alert">{flyerError}</p>}
          <small>Your browser chooses the download location. If needed, a save preview will open.</small>
        </aside>
      </section>}
    </div>
    </StandardPageScroll>
  </main>;
}

createRoot(document.getElementById('root')!).render(<QrCodeApp />);
