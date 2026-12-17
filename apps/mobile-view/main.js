import { adToBs, bsToAdString, getMonthData, getTodayBs, MIN_BS_YEAR, NEPALI_DAYS, NEPALI_MONTHS } from '../vendor/nepali-date-utils/index.js';
import { initializeDoctorModules } from './doctorModules.js';

const sourceMarkup = "<main class=\"mobile-app welcome-view\" id=\"welcome-view\">\n    <div class=\"welcome-art\">\n      <img class=\"welcome-image\" src=\"/mobile-view/sajilo-dental-welcome-hero.png\" alt=\"A dentist meeting with patients in a bright, modern dental clinic\">\n      <div class=\"welcome-brand\" aria-label=\"Sajilo Dental\"><span>Sajilo</span><strong>Dental</strong></div>\n    </div>\n    <section class=\"welcome-panel\" aria-labelledby=\"welcome-title\">\n      <h1 id=\"welcome-title\">Get started with Sajilo Dental</h1>\n      <button class=\"welcome-continue\" id=\"welcome-continue\" type=\"button\">Continue <svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M5 12h14m-6-6 6 6-6 6\"/></svg></button>\n    </section>\n  </main>\n  <main class=\"mobile-app auth-screen\" id=\"auth-view\" hidden>\n    <section class=\"auth-content\" aria-label=\"Doctor account access\">\n      <header class=\"auth-intro\">\n        <div class=\"auth-brand\"><img src=\"/assets/sajilo-dental-mark.svg\" alt=\"\"><span><strong>Sajilo</strong><span>Dental</span></span></div>\n        <h1 class=\"auth-heading\" id=\"auth-heading\">Welcome back</h1>\n        <p class=\"auth-subheading\" id=\"auth-subheading\">Sign in to continue to your clinic workspace.</p>\n      </header>\n      <div class=\"tabs auth-tabs\" role=\"tablist\" aria-label=\"Account access\">\n        <button class=\"tab\" id=\"login-tab\" type=\"button\" role=\"tab\" aria-selected=\"true\" aria-controls=\"login-form\">Login</button>\n        <button class=\"tab\" id=\"register-tab\" type=\"button\" role=\"tab\" aria-selected=\"false\" aria-controls=\"register-form\">Create Account</button>\n      </div>\n      <p class=\"auth-message\" id=\"auth-message\" role=\"status\" aria-live=\"polite\" hidden></p>\n      <form class=\"form auth-form\" id=\"login-form\" role=\"tabpanel\" aria-labelledby=\"login-tab\" aria-label=\"Sign in with email and password\">\n        <div class=\"field\"><label for=\"login-email\">Enter your email address</label><input id=\"login-email\" name=\"email\" type=\"email\" autocomplete=\"username\" placeholder=\"name@clinic.com\" required></div>\n        <div class=\"field\"><label for=\"login-password\">Password</label><div class=\"input-wrap\"><input id=\"login-password\" name=\"password\" type=\"password\" autocomplete=\"current-password\" placeholder=\"Enter your password\" required></div></div>\n        <button class=\"primary-button\" type=\"submit\">Continue</button>\n      </form>\n      <button class=\"auth-account-link\" type=\"button\" data-notice=\"Password reset can be added in a later update.\">Forgot password?</button>\n      <form class=\"form auth-form register-form\" id=\"register-form\" role=\"tabpanel\" aria-labelledby=\"register-tab\" aria-label=\"Create your doctor account\" hidden>\n        <div class=\"field\"><label for=\"register-name\">Full name</label><div class=\"prefixed-input\"><span class=\"name-prefix\" aria-hidden=\"true\">Dr.</span><input class=\"name-entry\" id=\"register-name\" name=\"fullName\" type=\"text\" autocomplete=\"name\" placeholder=\"Your name\" maxlength=\"160\" required></div></div>\n        <div class=\"field\"><label for=\"register-email\">Email</label><input id=\"register-email\" name=\"email\" type=\"email\" autocomplete=\"email\" placeholder=\"you@example.com\" maxlength=\"254\" required></div>\n        <div class=\"field\"><label for=\"register-dob-display\">Date of birth (BS)</label><div class=\"bs-date-control\"><input id=\"register-dob-display\" type=\"text\" autocomplete=\"off\" placeholder=\"Select Nepali date\" readonly aria-haspopup=\"dialog\" aria-controls=\"bs-date-dialog\" aria-required=\"true\"><button id=\"register-dob-open\" type=\"button\" aria-label=\"Choose date of birth in Bikram Sambat calendar\" aria-haspopup=\"dialog\" aria-controls=\"bs-date-dialog\"><svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><rect x=\"3.5\" y=\"5\" width=\"17\" height=\"16\" rx=\"2\"/><path d=\"M7.5 3v4M16.5 3v4M3.5 9.5h17M8 13h.01M12 13h.01M16 13h.01M8 17h.01M12 17h.01\"/></svg></button><input id=\"register-dob\" name=\"dateOfBirth\" type=\"hidden\" autocomplete=\"bday\"></div></div>\n        <div class=\"field\"><label for=\"register-experience\">Years of experience</label><input id=\"register-experience\" name=\"experienceYears\" type=\"number\" min=\"0\" max=\"80\" step=\"1\" inputmode=\"numeric\" placeholder=\"e.g. 5\" required></div>\n        <div class=\"field\"><label for=\"register-password\">Create a password</label><div class=\"input-wrap\"><input class=\"password-input\" id=\"register-password\" name=\"password\" type=\"password\" autocomplete=\"new-password\" minlength=\"8\" placeholder=\"At least 8 characters\" required><button class=\"show-password\" type=\"button\" data-toggle-password=\"register-password\" aria-label=\"Show password\">Show</button></div></div>\n        <button class=\"primary-button\" type=\"submit\">Create Account <span aria-hidden=\"true\">→</span></button>\n      </form>\n    </section>\n  </main>\n  <main class=\"mobile-app app-shell\" id=\"app-view\" hidden>\n    <section class=\"app-main\" id=\"page-content\" aria-live=\"polite\">\n      <div class=\"dashboard\" id=\"home-dashboard\">\n        <header class=\"dashboard-header\">\n          <div class=\"doctor-profile\">\n            <svg class=\"doctor-portrait\" viewBox=\"0 0 80 80\" role=\"img\" aria-label=\"Doctor wearing a stethoscope\">\n              <path d=\"M23 33c-2-16 5-27 17-27 13 0 19 10 17 27l-7-5H29z\" fill=\"#26374A\"/>\n              <ellipse cx=\"40\" cy=\"34\" rx=\"15\" ry=\"19\" fill=\"#E4B18C\"/>\n              <path d=\"M25 31c2-13 8-19 16-19 9 0 14 6 16 16-6-1-10-4-13-9-5 6-11 9-19 10z\" fill=\"#26374A\"/>\n              <path d=\"M31 35h.1m17 0h.1\" stroke=\"#26374A\" stroke-width=\"2.3\" stroke-linecap=\"round\"/>\n              <path d=\"M36 44c2.4 2 5.6 2 8 0\" fill=\"none\" stroke=\"#A65D55\" stroke-width=\"1.6\" stroke-linecap=\"round\"/>\n              <path d=\"M34 50h12v9l-6 6-6-6z\" fill=\"#D8A47F\"/>\n              <path d=\"M10 80c1-14 9-22 22-25l8 10 8-10c13 3 21 11 22 25z\" fill=\"#FFFFFF\" stroke=\"#D6E5EF\" stroke-width=\"1.4\"/>\n              <path d=\"m31 56 9 9 9-9-3 24H34z\" fill=\"#1686D9\"/>\n              <path d=\"m27 57 13 10-7 7-8-15m28-2L40 67l7 7 8-15\" fill=\"none\" stroke=\"#D6E5EF\" stroke-width=\"1.8\" stroke-linejoin=\"round\"/>\n              <path d=\"M30 55v6a10 10 0 0 0 20 0v-1\" fill=\"none\" stroke=\"#0B72CE\" stroke-width=\"2.2\" stroke-linecap=\"round\"/>\n              <circle cx=\"50\" cy=\"63\" r=\"3.2\" fill=\"#0B72CE\"/>\n              <circle cx=\"50\" cy=\"63\" r=\"1.2\" fill=\"#E4F5FF\"/>\n            </svg>\n            <div class=\"doctor-copy\">\n              <p class=\"dashboard-greeting\" id=\"home-greeting\">Good morning</p>\n              <h1 id=\"doctor-name\">Doctor profile</h1>\n              <p class=\"dashboard-date\" id=\"home-date\"></p>\n            </div>\n          </div>\n        </header>\n        <section class=\"home-section\" aria-labelledby=\"upcoming-title\">\n          <div class=\"section-heading\"><h2 id=\"upcoming-title\">Upcoming</h2></div>\n          <div class=\"schedule-tabs\" role=\"tablist\" aria-label=\"Upcoming schedule\">\n            <button class=\"schedule-chip\" id=\"followups-tab\" type=\"button\" role=\"tab\" aria-selected=\"true\" aria-controls=\"followups-list\">Follow-ups <span class=\"chip-count\" id=\"followups-count\">—</span></button>\n            <button class=\"schedule-chip\" id=\"appointments-tab\" type=\"button\" role=\"tab\" aria-selected=\"false\" aria-controls=\"appointments-list\">Appointments <span class=\"chip-count\" id=\"appointments-count\">—</span></button>\n          </div>\n          <div class=\"agenda-list\" id=\"followups-list\" role=\"tabpanel\" aria-labelledby=\"followups-tab\"></div>\n          <div class=\"agenda-list\" id=\"appointments-list\" role=\"tabpanel\" aria-labelledby=\"appointments-tab\" hidden></div>\n        </section>\n      </div>\n      <section class=\"data-page\" id=\"schedule-page\" aria-labelledby=\"schedule-title\" hidden>\n        <section class=\"schedule-navigation\" aria-label=\"Schedule navigation\">\n          <header class=\"page-header\"><h1 id=\"schedule-title\">Schedule</h1></header>\n        </section>\n        <section class=\"page-section\" aria-label=\"Follow-up schedule and date filters\">\n          <div class=\"filter-chips\" id=\"schedule-date-filters\" role=\"group\" aria-label=\"Filter follow-ups by date\">\n            <button class=\"filter-chip\" type=\"button\" data-schedule-filter=\"all\" aria-pressed=\"true\">All <span id=\"schedule-filter-all-count\"></span></button>\n            <button class=\"filter-chip\" type=\"button\" data-schedule-filter=\"today\" aria-pressed=\"false\">Today <span id=\"schedule-filter-today-count\"></span></button>\n            <button class=\"filter-chip\" type=\"button\" data-schedule-filter=\"week\" aria-pressed=\"false\">This week <span id=\"schedule-filter-week-count\"></span></button>\n            <button class=\"filter-chip\" type=\"button\" data-schedule-filter=\"upcoming\" aria-pressed=\"false\">Upcoming <span id=\"schedule-filter-upcoming-count\"></span></button>\n            <button class=\"filter-chip\" type=\"button\" data-schedule-filter=\"missed\" aria-pressed=\"false\">Missed <span id=\"schedule-filter-missed-count\"></span></button>\n          </div>\n          <div class=\"schedule-results\"><strong id=\"schedule-results-title\">Follow-ups</strong><span id=\"schedule-results-count\" aria-live=\"polite\">10 records</span></div>\n          <div class=\"agenda-list\" id=\"schedule-followups-list\" aria-live=\"polite\"></div>\n        </section>\n      </section>\n            <section class=\"data-page patient-page\" id=\"patients-page\" aria-labelledby=\"patients-title\" hidden>\n        <div class=\"patient-list-view\" id=\"patient-list-view\">\n          <header class=\"page-header patients-page-heading\"><h1 id=\"patients-title\">Patients</h1><p>Find the people connected to your care.</p></header>\n          <section class=\"page-section patient-directory\" aria-label=\"Patient directory\">\n            <div class=\"search-wrap patient-search\">\n              <svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><circle cx=\"10.8\" cy=\"10.8\" r=\"6.8\"/><path d=\"m16 16 4.5 4.5\"/></svg>\n              <label class=\"visually-hidden\" for=\"patients-search\">Search patients by name</label>\n              <input class=\"search-input\" id=\"patients-search\" type=\"search\" autocomplete=\"off\" maxlength=\"120\" placeholder=\"Search by patient name\" aria-controls=\"patients-list\">\n            </div>\n            <div class=\"page-section-heading patient-results-heading\"><h2>Your patients</h2><span class=\"section-count\" id=\"patients-count\" aria-live=\"polite\">0 patients</span></div>\n            <div class=\"data-list\" id=\"patients-list\" aria-live=\"polite\"></div>\n          </section>\n        </div>\n        <section class=\"patient-detail-view\" id=\"patient-detail-view\" aria-label=\"Patient record details\" hidden>\n          <header class=\"patient-detail-header\">\n            <button class=\"patient-back\" id=\"patient-detail-back\" type=\"button\" aria-label=\"Back to patients\"><svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"m15 18-6-6 6-6M9 12h12\"/></svg></button>\n            <h1 class=\"patient-detail-title\">Patient Detail</h1>\n          </header>\n          <div class=\"patient-detail-tabs\" id=\"patient-detail-tabs\" role=\"tablist\" aria-label=\"Patient record sections\"></div>\n          <div id=\"patient-detail-panel\" role=\"tabpanel\" aria-live=\"polite\"></div>\n        </section>\n      </section>\n      <section class=\"data-page case-page\" id=\"cases-page\" aria-labelledby=\"cases-title\" hidden>\n        <div class=\"case-list-view\" id=\"case-list-view\">\n          <header class=\"page-header cases-page-heading\"><h1 id=\"cases-title\">Cases</h1><p>Treatment work assigned to your care.</p></header>\n          <section class=\"page-section\" aria-label=\"Assigned cases\">\n            <div class=\"data-list\" id=\"cases-list\" aria-live=\"polite\"></div>\n          </section>\n        </div>\n        <section class=\"case-detail-view\" id=\"case-detail-view\" aria-label=\"Case detail\" hidden>\n          <header class=\"patient-detail-header\">\n            <button class=\"patient-back\" id=\"case-detail-back\" type=\"button\" aria-label=\"Back to cases\"><svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"m15 18-6-6 6-6M9 12h12\"/></svg></button>\n            <h1 class=\"patient-detail-title\">Case Detail</h1>\n          </header>\n          <article class=\"case-detail-overview\">\n            <div class=\"case-detail-identity\"><h2 id=\"case-detail-name\"></h2><p id=\"case-detail-patient\"></p><span id=\"case-detail-id\"></span></div>\n            <div class=\"case-detail-progress-copy\"><span>Stage progress</span><strong id=\"case-detail-progress-copy\"></strong></div>\n            <div class=\"case-detail-track\" role=\"progressbar\" id=\"case-detail-progress\" aria-label=\"Case stage progress\" aria-valuemin=\"0\"><span></span></div>\n          </article>\n          <section class=\"case-detail-section\" aria-labelledby=\"case-protocol-heading\">\n            <div class=\"case-detail-section-heading\"><h2 id=\"case-protocol-heading\">Treatment protocol</h2><span class=\"case-protocol-count\" id=\"case-protocol-count\"></span></div>\n            <div class=\"case-protocol-track\" id=\"case-protocol-track\" aria-label=\"Treatment protocols\"></div>\n          </section>\n        </section>\n      </section>\n      <section class=\"data-page\" id=\"earnings-page\" aria-labelledby=\"earnings-title\" hidden>\n        <header class=\"page-header\"><h1 id=\"earnings-title\">Earnings</h1></header>\n        <section class=\"page-section\" aria-label=\"Salary slip history\">\n          <div class=\"page-section-heading\"><h2>Salary slip history</h2><span class=\"section-count\" id=\"salary-count\"></span></div>\n          <div class=\"data-list\" id=\"salary-list\"></div>\n        </section>\n      </section>\n\n    </section>\n    <nav class=\"bottom-nav\" aria-label=\"Main navigation\">\n      <button class=\"nav-item\" type=\"button\" data-page=\"home\" aria-current=\"page\" aria-label=\"Home\">\n        <svg class=\"nav-icon\" viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"m3.5 10 8.5-7 8.5 7v9a1.5 1.5 0 0 1-1.5 1.5h-14A1.5 1.5 0 0 1 3.5 19z\"/><path d=\"M9 20.5v-6h6v6\"/></svg><span>Home</span>\n      </button>\n      <button class=\"nav-item\" type=\"button\" data-page=\"schedule\" aria-label=\"Schedule\">\n        <svg class=\"nav-icon\" viewBox=\"0 0 24 24\" aria-hidden=\"true\"><rect x=\"3.5\" y=\"5.5\" width=\"17\" height=\"15\" rx=\"2\"/><path d=\"M7.5 3.5v4M16.5 3.5v4M3.5 10h17M8 13.5h.01M12 13.5h.01M16 13.5h.01M8 17h.01M12 17h.01\"/></svg><span>Schedule</span>\n      </button>\n      <button class=\"nav-item\" type=\"button\" data-page=\"patients\" aria-label=\"Patients\" hidden>\n        <svg class=\"nav-icon\" viewBox=\"0 0 24 24\" aria-hidden=\"true\"><circle cx=\"9\" cy=\"8\" r=\"3.2\"/><path d=\"M3 19.5v-1.2a6 6 0 0 1 12 0v1.2zM16 5.2a3.1 3.1 0 0 1 0 5.9M18 14a4.7 4.7 0 0 1 3 4.3v1.2h-3\"/></svg><span>Patients</span>\n      </button>\n      <button class=\"nav-item\" type=\"button\" data-page=\"cases\" aria-label=\"Cases\">\n        <svg class=\"nav-icon\" viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M7 4.5h10a2 2 0 0 1 2 2v13H8.5A2.5 2.5 0 0 1 6 17V6.5a2 2 0 0 1 2-2z\"/><path d=\"M6 7H5a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h12M10 9h6m-6 4h6m-6 4h4\"/></svg><span>Cases</span>\n      </button>\n      <button class=\"nav-item\" type=\"button\" data-page=\"earnings\" aria-label=\"Earnings\">\n        <svg class=\"nav-icon\" viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M4 6.5h14.5A1.5 1.5 0 0 1 20 8v11a1.5 1.5 0 0 1-1.5 1.5h-13A2.5 2.5 0 0 1 3 18V7.5A2.5 2.5 0 0 1 5.5 5H17\"/><path d=\"M20 11h-5a2 2 0 0 0 0 4h5M15 13h.01\"/></svg><span>Earnings</span>\n      </button>\n\n    </nav>\n  </main>\n  <div class=\"sheet-backdrop\" id=\"sheet-backdrop\" hidden>\n    <section class=\"bottom-sheet\" id=\"detail-sheet\" role=\"dialog\" aria-modal=\"true\" aria-labelledby=\"sheet-title\" tabindex=\"-1\">\n      <div class=\"sheet-handle-area\" id=\"sheet-handle\" role=\"button\" tabindex=\"0\" aria-label=\"Drag or tap to expand details\" aria-expanded=\"false\"><span class=\"sheet-handle\"></span></div>\n      <header class=\"sheet-heading\">\n        <div><p class=\"sheet-type\" id=\"sheet-type\">Appointment</p><h2 id=\"sheet-title\">Consultation</h2></div>\n        <button class=\"sheet-close\" id=\"sheet-close\" type=\"button\" aria-label=\"Close details\"><svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"m6 6 12 12M18 6 6 18\"/></svg></button>\n      </header>\n      <div class=\"sheet-scroll\">\n        <div class=\"sheet-person\">\n          <span class=\"sheet-avatar\" id=\"sheet-avatar\" aria-hidden=\"true\"></span>\n          <div class=\"sheet-person-copy\"><span id=\"sheet-label-1\">Patient</span><strong id=\"sheet-patient\"></strong></div>\n        </div>\n        <div class=\"sheet-details\">\n          <div class=\"sheet-detail\"><span id=\"sheet-label-3\">Date</span><strong id=\"sheet-date\"></strong></div>\n          <div class=\"sheet-detail\"><span id=\"sheet-label-4\">Time</span><strong id=\"sheet-time\"></strong></div>\n          <div class=\"sheet-detail sheet-status\"><span id=\"sheet-label-2\">Status</span><strong id=\"sheet-status\"></strong></div>\n        </div>\n        <section class=\"sheet-note\"><h3 id=\"sheet-note-title\">Details</h3><p id=\"sheet-details-copy\"></p></section>\n      </div>\n    </section>\n  </div>\n  <div class=\"notice\" id=\"notice\" role=\"status\" aria-live=\"polite\"></div>";

function initializeSourceMobileView(root, host) {
const loginTab = root.querySelector('#login-tab');
    const registerTab = root.querySelector('#register-tab');
    const loginForm = root.querySelector('#login-form');
    const registerForm = root.querySelector('#register-form');
    const loginEmail = root.querySelector('#login-email');
    const loginPassword = root.querySelector('#login-password');
    const heading = root.querySelector('#auth-heading');
    const authSubheading = root.querySelector('#auth-subheading');
    const forgotPasswordButton = root.querySelector('.auth-account-link');
    const welcomeView = root.querySelector('#welcome-view');
    const welcomeContinue = root.querySelector('#welcome-continue');
    const authView = root.querySelector('#auth-view');
    const appView = root.querySelector('#app-view');
    const homeDashboard = root.querySelector('#home-dashboard');
    const pages = Object.fromEntries(['schedule', 'patients', 'cases', 'earnings'].map(page => [page, root.querySelector(`#${page}-page`)]));
    const pageContent = root.querySelector('#page-content');
    const profilePage = document.createElement('section');
    profilePage.className = 'data-page profile-page';
    profilePage.id = 'profile-page';
    profilePage.hidden = true;
    profilePage.setAttribute('aria-label', 'Doctor profile');
    profilePage.innerHTML = `
      <section class="profile-overview-view" id="profile-overview-view" aria-labelledby="profile-title">
        <header class="page-header profile-page-heading"><h1 id="profile-title">Profile</h1><p>Your account and quick links.</p></header>
        <section class="profile-card" aria-label="Doctor account information">
          <div class="profile-identity">
            <div class="profile-avatar-host" id="profile-avatar"></div>
            <div class="profile-identity-copy"><h2 id="profile-name">Doctor profile</h2><p id="profile-email"></p><div class="profile-experience-row"><span>Experience</span><strong id="profile-experience-value"></strong></div></div>
          </div>
        </section>
        <nav class="profile-options" aria-label="Profile options">
          <button class="profile-option" id="profile-edit-button" type="button"><span class="profile-option-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="m15 5 4 4M4 20l4.2-.9L19 8.3a2.1 2.1 0 0 0-3-3L5.2 16.1z"/></svg></span><span class="profile-option-copy"><strong>Edit profile</strong><small>Name, birth date, and experience</small></span><span class="profile-option-chevron" aria-hidden="true"></span></button>
          <button class="profile-option" id="profile-salary-button" type="button"><span class="profile-option-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 6.5h14.5A1.5 1.5 0 0 1 20 8v11a1.5 1.5 0 0 1-1.5 1.5h-13A2.5 2.5 0 0 1 3 18V7.5A2.5 2.5 0 0 1 5.5 5H17"/><path d="M20 11h-5a2 2 0 0 0 0 4h5M15 13h.01"/></svg></span><span class="profile-option-copy"><strong>Salary slip history</strong><small>Review your recorded salary slips</small></span><span class="profile-option-chevron" aria-hidden="true"></span></button>
          <button class="profile-option profile-option-danger" id="profile-signout-button" type="button"><span class="profile-option-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M10 4H5.5A1.5 1.5 0 0 0 4 5.5v13A1.5 1.5 0 0 0 5.5 20H10M14 8l4 4-4 4m4-4H9"/></svg></span><span class="profile-option-copy"><strong>Log out</strong><small>Sign out of this doctor account</small></span></button>
        </nav>
      </section>
      <section class="profile-edit-view" id="profile-edit-view" aria-labelledby="profile-edit-title" hidden>
        <header class="profile-subpage-header"><button class="profile-back-button" id="profile-edit-back" type="button" aria-label="Back to Profile"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 18-6-6 6-6M9 12h12"/></svg></button><div><h1 id="profile-edit-title">Edit profile</h1></div></header>
        <p class="profile-subpage-copy">Update your details. Your sign-in email stays read-only.</p>
        <form class="form profile-edit-form" id="profile-edit-form">
          <div class="field"><label for="profile-edit-name">Full name</label><input id="profile-edit-name" name="fullName" type="text" autocomplete="name" maxlength="160" required></div>
          <div class="field"><label for="profile-edit-dob-display">Date of birth (BS)</label><div class="bs-date-control"><input id="profile-edit-dob-display" type="text" autocomplete="off" placeholder="Select Nepali date" readonly aria-haspopup="dialog" aria-controls="bs-date-dialog" aria-required="true"><button id="profile-edit-dob-open" type="button" aria-label="Choose date of birth in Bikram Sambat calendar" aria-haspopup="dialog" aria-controls="bs-date-dialog"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="16" rx="2"/><path d="M7.5 3v4M16.5 3v4M3.5 9.5h17M8 13h.01M12 13h.01M16 13h.01M8 17h.01M12 17h.01"/></svg></button><input id="profile-edit-dob" name="dateOfBirth" type="hidden"></div></div>
          <div class="field"><label for="profile-edit-experience">Years of experience</label><input id="profile-edit-experience" name="experienceYears" type="number" min="0" max="80" step="1" inputmode="numeric" required></div>
          <p class="profile-form-message" id="profile-edit-message" role="status" aria-live="polite" hidden></p>
          <div class="profile-edit-actions"><button class="primary-button" id="profile-save-button" type="submit">Save changes</button></div>
        </form>
      </section>`;
    pageContent.append(profilePage);
    pages.profile = profilePage;
    const installGuide = document.createElement('main');
    installGuide.className = 'mobile-app install-guide';
    installGuide.id = 'install-guide';
    installGuide.hidden = true;
    installGuide.setAttribute('aria-labelledby', 'install-guide-title');
    installGuide.innerHTML = `
      <header class="patient-detail-header install-guide-header">
        <button class="patient-back install-guide-back" id="install-guide-back" type="button" aria-label="Back">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 18-6-6 6-6M9 12h12"/></svg>
        </button>
        <h1 class="patient-detail-title">Install Sajilo Dental</h1>
      </header>
      <div class="install-guide-content">
        <p class="install-guide-eyebrow">YOUR CLINIC, ONE TAP AWAY</p>
        <h1 id="install-guide-title">Add Sajilo Dental to your phone</h1>
        <p class="install-guide-intro">You can open Sajilo Dental from your phone's home screen. Your browser may ask you to confirm before it adds the app.</p>
        <section class="install-guide-native" aria-label="Browser install prompt">
          <p id="install-guide-status" role="status" aria-live="polite">No one-tap install prompt is available in this browser. Follow the steps for your device.</p>
          <button class="primary-button" id="install-guide-native-button" type="button" hidden>Install now</button>
        </section>
        <section class="install-guide-steps" aria-labelledby="install-android-title">
          <h2 id="install-android-title">Android</h2>
          <ol>
            <li>In Chrome or Brave, open the browser menu.</li>
            <li>Choose <strong>Install app</strong> or <strong>Add to Home screen</strong>.</li>
            <li>Confirm the browser prompt. If it offers a shortcut, you can add that too.</li>
          </ol>
        </section>
        <section class="install-guide-steps" aria-labelledby="install-ios-title">
          <h2 id="install-ios-title">iPhone</h2>
          <ol>
            <li>Open this site in Safari, then tap the <strong>Share</strong> button.</li>
            <li>Choose <strong>Add to Home Screen</strong>. On older iOS versions, scroll the Share menu if you do not see it right away.</li>
            <li>Tap <strong>Add</strong>. If another iPhone browser does not show this option, use Safari.</li>
          </ol>
        </section>
        <p class="install-guide-note">After adding it, tap the Sajilo Dental icon on your home screen to open it. The browser and device decide whether it opens as a standalone app or a home-screen shortcut.</p>
      </div>`;
    root.append(installGuide);
    const installGuideBack = installGuide.querySelector('#install-guide-back');
    const installGuideStatus = installGuide.querySelector('#install-guide-status');
    const nativeInstallButton = installGuide.querySelector('#install-guide-native-button');
    let installReturnView = welcomeView;
    let installReturnFocus = null;

    function refreshInstallControls() {
      const installApi = window.SajiloDentalPWA;
      const standalone = installApi?.isStandalone() ?? false;
      const canPrompt = installApi?.canPromptInstall() ?? false;
      root.querySelectorAll('[data-install-entry]').forEach((button) => {
        button.hidden = standalone;
      });
      nativeInstallButton.hidden = standalone || !canPrompt;
      if (standalone) {
        installGuideStatus.textContent = 'Sajilo Dental is already running as an installed app.';
      } else if (canPrompt) {
        installGuideStatus.textContent = 'Your browser can open its install confirmation. Tap Install now, then confirm to add Sajilo Dental.';
      } else if (!installGuideStatus.dataset.actionResult) {
        installGuideStatus.textContent = 'No one-tap install prompt is available in this browser. Follow the steps for your device.';
      }
    }

    function openInstallGuide(triggerButton) {
      installReturnView = [welcomeView, authView, appView].find((view) => !view.hidden) || welcomeView;
      installReturnFocus = triggerButton;
      installReturnView.hidden = true;
      installGuide.hidden = false;
      installGuide.scrollTop = 0;
      installGuide.querySelector('.install-guide-content').scrollTop = 0;
      refreshInstallControls();
      installGuideBack.focus();
    }

    function closeInstallGuide() {
      installGuide.hidden = true;
      installReturnView.hidden = false;
      if (installReturnFocus?.isConnected) installReturnFocus.focus();
    }

    installGuideBack.addEventListener('click', closeInstallGuide);
    installGuide.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') closeInstallGuide();
    });
    nativeInstallButton.addEventListener('click', async () => {
      nativeInstallButton.disabled = true;
      installGuideStatus.dataset.actionResult = 'true';
      try {
        const result = await window.SajiloDentalPWA?.promptInstall();
        if (result === 'accepted') {
          installGuideStatus.textContent = 'Sajilo Dental is being added. Confirm the browser prompt if it is still open.';
        } else if (result === 'dismissed') {
          installGuideStatus.textContent = 'Installation was cancelled. You can try again or follow the steps for your device.';
        } else {
          installGuideStatus.textContent = 'A quick install is not available right now. Follow the steps for your device.';
        }
      } catch {
        installGuideStatus.textContent = 'A quick install could not be opened. Follow the steps for your device.';
      } finally {
        nativeInstallButton.disabled = false;
        refreshInstallControls();
      }
    });

    async function handleInstallEntry(event) {
      const triggerButton = event.currentTarget;
      const installApi = window.SajiloDentalPWA;
      if (!installApi?.canPromptInstall()) {
        openInstallGuide(triggerButton);
        return;
      }

      try {
        // Call promptInstall directly from this click so the browser retains the user gesture.
        const result = await installApi.promptInstall();
        refreshInstallControls();
        if (result !== 'accepted') openInstallGuide(triggerButton);
      } catch {
        openInstallGuide(triggerButton);
      }
    }

    function addInstallControl(container, buttonId, buttonClass, title) {
      const button = document.createElement('button');
      button.id = buttonId;
      button.className = buttonClass;
      button.type = 'button';
      button.textContent = title;
      button.dataset.installEntry = 'true';
      button.addEventListener('click', handleInstallEntry);
      container.append(button);
      refreshInstallControls();
      return button;
    }
    addInstallControl(
      welcomeView.querySelector('.welcome-panel'),
      'welcome-install-button',
      'welcome-install-button',
      'Install Sajilo Dental',
    );
    addInstallControl(
      authView.querySelector('.auth-content'),
      'auth-install-button',
      'auth-install-button',
      'Install Sajilo Dental',
    );
    const profileOptions = profilePage.querySelector('.profile-options');
    const profileInstallControl = addInstallControl(
      profileOptions,
      'profile-install-button',
      'profile-option profile-install-button',
      'Install Sajilo Dental',
    );
    profileOptions.querySelector('#profile-signout-button').before(profileInstallControl);
    const profileInstallButton = profileInstallControl;
    profileInstallButton.innerHTML = '<span class="profile-option-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 3v12m-4-4 4 4 4-4"/><path d="M5 14v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5"/></svg></span><span class="profile-option-copy"><strong>Install Sajilo Dental</strong><small>Add the doctor workspace to your home screen</small></span><span class="profile-option-chevron" aria-hidden="true"></span>';
    window.addEventListener('sajilo-pwa-statechange', refreshInstallControls);
    refreshInstallControls();
    const profileNavButton = root.querySelector('[data-page="earnings"]');
    profileNavButton.dataset.page = 'profile';
    profileNavButton.setAttribute('aria-label', 'Profile');
    profileNavButton.innerHTML = '<svg class="nav-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="3.5"/><path d="M4.5 20v-1a7.5 7.5 0 0 1 15 0v1z"/></svg><span>Profile</span>';
    const profileOverviewView = profilePage.querySelector('#profile-overview-view');
    const profileEditView = profilePage.querySelector('#profile-edit-view');
    const profileEditButton = profilePage.querySelector('#profile-edit-button');
    const salaryHistoryButton = profilePage.querySelector('#profile-salary-button');
    const profileEditForm = profilePage.querySelector('#profile-edit-form');
    const profileEditMessage = profilePage.querySelector('#profile-edit-message');
    const profileDob = profilePage.querySelector('#profile-edit-dob');
    const profileDobDisplay = profilePage.querySelector('#profile-edit-dob-display');
    const profileDobOpen = profilePage.querySelector('#profile-edit-dob-open');
    const salaryPageHeader = pages.earnings.querySelector('.page-header');
    salaryPageHeader.classList.add('profile-subpage-header', 'salary-history-header');
    const salaryBackButton = document.createElement('button');
    salaryBackButton.className = 'profile-back-button';
    salaryBackButton.type = 'button';
    salaryBackButton.setAttribute('aria-label', 'Back to Profile');
    salaryBackButton.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 18-6-6 6-6M9 12h12"/></svg>';
    const salaryHeading = salaryPageHeader.querySelector('h1');
    salaryHeading.textContent = 'Salary slip history';
    salaryPageHeader.replaceChildren(salaryBackButton, salaryHeading);
    pages.earnings.querySelector('.page-section-heading h2').textContent = 'Your salary slips';
    const profileSignoutDialog = document.createElement('dialog');
    profileSignoutDialog.className = 'profile-signout-dialog';
    profileSignoutDialog.setAttribute('aria-labelledby', 'profile-signout-title');
    profileSignoutDialog.innerHTML = '<section class="profile-signout-card"><p class="profile-eyebrow">SAJILO DENTAL</p><h2 id="profile-signout-title">Sign out?</h2><p>You will need your email and password to sign in again.</p><p class="profile-form-message" id="profile-signout-message" role="status" aria-live="polite" hidden></p><div class="profile-edit-actions"><button class="profile-secondary-button" id="profile-signout-cancel" type="button">Cancel</button><button class="profile-danger-button" id="profile-signout-confirm" type="button">Sign out</button></div></section>';
    root.append(profileSignoutDialog);
    const profileSignoutMessage = profileSignoutDialog.querySelector('#profile-signout-message');
    const profileSignoutConfirm = profileSignoutDialog.querySelector('#profile-signout-confirm');
    let activeDoctorUser = null;
    let activeDoctorProfile = null;
    const appointmentsTab = root.querySelector('#appointments-tab');
    const followupsTab = root.querySelector('#followups-tab');
    const appointmentsList = root.querySelector('#appointments-list');
    const followupsList = root.querySelector('#followups-list');
    const scheduleFollowupsList = root.querySelector('#schedule-followups-list');
    let activeScheduleFilter = 'all';
    const scheduleHeaderPanel = root.querySelector('.schedule-navigation');
    const schedulePageHeader = scheduleHeaderPanel.querySelector('.page-header');
    schedulePageHeader.classList.add('schedule-page-heading');
    const scheduleIntro = document.createElement('p');
    scheduleIntro.textContent = 'Follow the week ahead and keep every visit moving.';
    schedulePageHeader.append(scheduleIntro);
    const scheduleClinicFilters = document.createElement('div');
    scheduleClinicFilters.className = 'clinic-filter-chips filter-chips';
    scheduleClinicFilters.setAttribute('role', 'group');
    scheduleClinicFilters.setAttribute('aria-label', 'Filter follow-ups by clinic');
    schedulePageHeader.after(scheduleClinicFilters);
    const scheduleOverview = document.createElement('section');
    scheduleOverview.className = 'home-overview schedule-overview';
    scheduleOverview.hidden = false;
    scheduleOverview.setAttribute('aria-labelledby', 'schedule-overview-title');
    scheduleOverview.innerHTML = '<div class="home-overview-heading"><div><p>FOLLOW-UP OVERVIEW</p><h2 id="schedule-overview-title">At a glance</h2></div><span class="home-overview-note" id="schedule-overview-date">Clinic date</span></div><div class="home-overview-stats"><div class="home-overview-stat"><strong id="schedule-overview-today-count">—</strong><span>Follow-ups today</span></div><div class="home-overview-stat"><strong id="schedule-overview-attention-count">—</strong><span>Needs attention</span></div></div>';
    scheduleClinicFilters.after(scheduleOverview);
    const scheduleStatePanel = document.createElement('div');
    scheduleStatePanel.className = 'schedule-state';
    scheduleStatePanel.hidden = true;
    scheduleStatePanel.setAttribute('role', 'status');
    scheduleStatePanel.setAttribute('aria-live', 'polite');
    scheduleHeaderPanel.after(scheduleStatePanel);
    const scheduleRecordsSection = root.querySelector('#schedule-page .page-section');
    scheduleRecordsSection.setAttribute('aria-label', 'Follow-up schedule and date filters');
    const scheduleDateFilters = root.querySelector('#schedule-date-filters');
    const scheduleDateRange = document.createElement('section');
    scheduleDateRange.className = 'schedule-date-range';
    scheduleDateRange.setAttribute('aria-labelledby', 'schedule-date-range-title');
    const scheduleDateHeading = document.createElement('div');
    scheduleDateHeading.className = 'schedule-date-heading';
    scheduleDateHeading.innerHTML = '<h3 id="schedule-date-range-title">Date range</h3><span id="schedule-date-range-label">All dates</span>';
    scheduleRecordsSection.prepend(scheduleDateRange);
    scheduleDateRange.append(scheduleDateHeading, scheduleDateFilters);
    let scheduleGroups = [];
    let scheduleClinics = [];
    let selectedHomeClinicId = '';
    let selectedScheduleClinicId = '';
    let doctorScheduleUser = null;
    let scheduleStatus = 'idle';
    let scheduleErrorMessage = '';
    let scheduleRequestVersion = 0;
    let activeContentPage = 'home';
    const upcomingSection = root.querySelector('[aria-labelledby="upcoming-title"]');
    const homeClinicFilters = document.createElement('div');
    homeClinicFilters.className = 'clinic-filter-chips filter-chips';
    homeClinicFilters.setAttribute('role', 'group');
    homeClinicFilters.setAttribute('aria-label', 'Filter Home by clinic');
    const dashboardHeader = root.querySelector('.dashboard-header');
    const homeStatePanel = document.createElement('div');
    homeStatePanel.className = 'schedule-state';
    homeStatePanel.hidden = true;
    homeStatePanel.setAttribute('role', 'status');
    homeStatePanel.setAttribute('aria-live', 'polite');
    dashboardHeader.after(homeStatePanel);
    homeStatePanel.after(homeClinicFilters);
    const homeOverview = document.createElement('section');
    homeOverview.className = 'home-overview';
    homeOverview.setAttribute('aria-labelledby', 'home-overview-title');
    homeOverview.innerHTML = '<div class="home-overview-heading"><div><p>YOUR DAY</p><h2 id="home-overview-title">At a glance</h2></div><span class="home-overview-note">Today</span></div><div class="home-overview-stats"><div class="home-overview-stat"><strong id="home-today-appointments">—</strong><span>Appointments</span></div><div class="home-overview-stat"><strong id="home-today-followups">—</strong><span>Follow-ups</span></div></div>';
    homeClinicFilters.after(homeOverview);
    upcomingSection.querySelector('.section-heading').classList.add('home-section-heading');
    const homeWeekLabel = document.createElement('span');
    homeWeekLabel.className = 'home-week-label';
    homeWeekLabel.textContent = 'This week';
    upcomingSection.querySelector('.section-heading').append(homeWeekLabel);
    const sheetBackdrop = root.querySelector('#sheet-backdrop');
    const detailSheet = root.querySelector('#detail-sheet');
    const sheetClinic = document.createElement('div');
    sheetClinic.className = 'sheet-detail';
    const sheetClinicLabel = document.createElement('span');
    sheetClinicLabel.textContent = 'Clinic';
    const sheetClinicName = document.createElement('strong');
    sheetClinic.append(sheetClinicLabel, sheetClinicName);
    detailSheet.querySelector('.sheet-details').prepend(sheetClinic);
    const sheetHandle = root.querySelector('#sheet-handle');
    const sheetClose = root.querySelector('#sheet-close');
    const notice = root.querySelector('#notice');
    const authMessage = root.querySelector('#auth-message');
    const registerDob = root.querySelector('#register-dob');
    const registerDobDisplay = root.querySelector('#register-dob-display');
    const registerDobOpen = root.querySelector('#register-dob-open');
    const authLoading = document.createElement('div');
    authLoading.className = 'auth-loading-backdrop';
    authLoading.hidden = true;
    authLoading.setAttribute('role', 'dialog');
    authLoading.setAttribute('aria-modal', 'true');
    authLoading.setAttribute('aria-labelledby', 'auth-loading-title');
    authLoading.setAttribute('aria-describedby', 'auth-loading-message');
    authLoading.tabIndex = -1;
    authLoading.innerHTML = '<section class="auth-loading-dialog"><div class="auth-loading-brand"><img src="/assets/sajilo-dental-mark.svg" alt=""><p><strong>Sajilo</strong><span>Dental</span></p></div><span class="auth-loading-spinner" aria-hidden="true"></span><h2 id="auth-loading-title">Sajilo Dental</h2><p id="auth-loading-message" role="status" aria-live="polite"></p></section>';
    root.append(authLoading);
    const authLoadingMessage = authLoading.querySelector('#auth-loading-message');
    const bsDateDialog = document.createElement('dialog');
    bsDateDialog.className = 'bs-date-dialog';
    bsDateDialog.id = 'bs-date-dialog';
    bsDateDialog.setAttribute('aria-labelledby', 'bs-date-title');
    bsDateDialog.innerHTML = '<section class="bs-date-card"><header class="bs-date-heading"><div><h2 id="bs-date-title">Choose a Nepali date</h2></div><button class="bs-date-close" type="button" aria-label="Close calendar">×</button></header><div class="bs-date-selectors"><label>Month<select id="bs-date-month"></select></label><label>Year<select id="bs-date-year"></select></label></div><div class="bs-date-grid" id="bs-date-grid" role="grid" aria-label="Bikram Sambat calendar"></div></section>';
    root.append(bsDateDialog);
    const bsDateMonth = bsDateDialog.querySelector('#bs-date-month');
    const bsDateYear = bsDateDialog.querySelector('#bs-date-year');
    const bsDateGrid = bsDateDialog.querySelector('#bs-date-grid');
    const bsDateClose = bsDateDialog.querySelector('.bs-date-close');
    let bsCalendarView = getTodayBs().split('-').map(Number);
    let bsDateOpener = null;
    let bsDateValueTarget = registerDob;
    let bsDateDisplayTarget = registerDobDisplay;
    let authLoadingFocus = null;
    let noticeTimer;
    let doctorAuthContextPromise = null;
    let lastViewTrigger = null;
    let dragStartY = null;
    let lastHandleDragAt = 0;
    const now = new Date();

    const bsMonthNames = ['Baisakh', 'Jestha', 'Asar', 'Shrawan', 'Bhadra', 'Ashwin', 'Kartik', 'Mangsir', 'Poush', 'Magh', 'Falgun', 'Chaitra'];
    function bsParts(date) {
      return adToBs(date);
    }
    function formatBsDate(date) {
      const parts = bsParts(date);
      return `${parts.day} ${bsMonthNames[parts.month - 1]} ${parts.year} BS`;
    }
    function renderDoctorProfile(profile) {
      if (!profile) return;
      activeDoctorProfile = profile;
      const fullName = String(profile.fullName || '').trim().replace(/^Dr\.?\s*/i, '');
      const displayName = fullName ? `Dr. ${fullName}` : fallbackDoctorName;
      root.querySelector('#doctor-name').textContent = displayName;
      profilePage.querySelector('#profile-name').textContent = displayName;
      profilePage.querySelector('#profile-email').textContent = profile.email || '';
      const birthDate = typeof profile.dateOfBirth === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(profile.dateOfBirth)
        ? new Date(`${profile.dateOfBirth}T12:00:00`)
        : null;
      const experience = Number(profile.experienceYears);
      profilePage.querySelector('#profile-experience-value').textContent = Number.isFinite(experience)
        ? `${experience} ${experience === 1 ? 'year' : 'years'}`
        : 'Not set';
      profilePage.querySelector('#profile-edit-name').value = fullName;
      profileDob.value = profile.dateOfBirth || '';
      profileDobDisplay.value = birthDate && !Number.isNaN(birthDate.valueOf()) ? formatBsDate(birthDate) : '';
      profilePage.querySelector('#profile-edit-experience').value = Number.isFinite(experience) ? String(experience) : '';
      const homeAvatar = root.querySelector('.doctor-portrait');
      const avatarHost = profilePage.querySelector('#profile-avatar');
      if (homeAvatar && avatarHost && !avatarHost.firstElementChild) {
        const avatar = homeAvatar.cloneNode(true);
        avatar.classList.add('profile-avatar');
        avatarHost.append(avatar);
      }
    }

    function setMode(mode) {
      const registering = mode === 'register';
      loginTab.setAttribute('aria-selected', String(!registering));
      registerTab.setAttribute('aria-selected', String(registering));
      loginForm.hidden = registering;
      registerForm.hidden = !registering;
      heading.textContent = registering ? 'Create your account' : 'Welcome back';
      authSubheading.textContent = registering
        ? 'Set up your Sajilo Dental doctor profile.'
        : 'Sign in to continue to your clinic workspace.';
      forgotPasswordButton.hidden = registering;
      authMessage.hidden = true;
      authMessage.textContent = '';
    }
    function renderBsCalendar() {
      const viewYear = bsCalendarView[0];
      const viewMonth = bsCalendarView[1];
      const today = getTodayBs().split('-').map(Number);
      bsDateMonth.innerHTML = NEPALI_MONTHS.map((month, index) => '<option value="' + (index + 1) + '">' + month + '</option>').join('');
      bsDateYear.innerHTML = Array.from({ length: today[0] - MIN_BS_YEAR + 1 }, (_, index) => {
        const year = MIN_BS_YEAR + index;
        return '<option value="' + year + '">' + year + ' BS</option>';
      }).join('');
      bsDateMonth.value = String(viewMonth);
      bsDateYear.value = String(viewYear);
      const monthData = getMonthData(viewYear, viewMonth);
      const weekdayMarkup = NEPALI_DAYS.map(day => '<span class="bs-date-weekday" role="columnheader">' + day + '</span>').join('');
      const blanks = Array.from({ length: monthData.startDay || 0 }, () => '<span class="bs-date-empty" aria-hidden="true"></span>').join('');
      const dayMarkup = Array.from({ length: monthData.totalDays || 0 }, (_, index) => {
        const day = index + 1;
        const future = viewYear > today[0] || (viewYear === today[0] && (viewMonth > today[1] || (viewMonth === today[1] && day > today[2])));
        const adDate = bsToAdString(String(viewYear) + '-' + String(viewMonth).padStart(2, '0') + '-' + String(day).padStart(2, '0'));
        const selected = bsDateValueTarget.value === adDate;
        const current = viewYear === today[0] && viewMonth === today[1] && day === today[2];
        const label = NEPALI_MONTHS[viewMonth - 1] + ' ' + day + ', ' + viewYear + ' BS';
        return '<button class="bs-date-day' + (selected ? ' is-selected' : '') + '" type="button" role="gridcell" data-bs-day="' + day + '" aria-label="' + label + '"' + (current ? ' aria-current="date"' : '') + (future ? ' disabled' : '') + '>' + day + '</button>';
      }).join('');
      bsDateGrid.innerHTML = weekdayMarkup + blanks + dayMarkup;
    }
    function openBsCalendar(valueTarget = registerDob, displayTarget = registerDobDisplay) {
      bsDateValueTarget = valueTarget;
      bsDateDisplayTarget = displayTarget;
      bsDateOpener = root.activeElement;
      if (bsDateValueTarget.value) {
        const selected = adToBs(new Date(bsDateValueTarget.value + 'T12:00:00'));
        bsCalendarView = [selected.year, selected.month];
      } else {
        bsCalendarView = getTodayBs().split('-').slice(0, 2).map(Number);
      }
      renderBsCalendar();
      bsDateDialog.showModal();
      bsDateMonth.focus({ preventScroll: true });
    }
    const originalSubmitContent = new WeakMap();
    function setSubmitLoading(button, loading, label) {
      if (loading) {
        originalSubmitContent.set(button, button.innerHTML);
        button.innerHTML = '<span class="button-spinner" aria-hidden="true"></span><span class="visually-hidden">' + label + '</span>';
        button.setAttribute('aria-label', label);
        button.setAttribute('aria-busy', 'true');
        button.disabled = true;
      } else {
        button.innerHTML = originalSubmitContent.get(button) || 'Continue';
        button.removeAttribute('aria-label');
        button.removeAttribute('aria-busy');
        button.disabled = false;
      }
    }
    registerDobOpen.addEventListener('click', openBsCalendar);
    registerDobDisplay.addEventListener('click', openBsCalendar);
    profileDobOpen.addEventListener('click', () => openBsCalendar(profileDob, profileDobDisplay));
    profileDobDisplay.addEventListener('click', () => openBsCalendar(profileDob, profileDobDisplay));
    bsDateClose.addEventListener('click', () => bsDateDialog.close());
    bsDateDialog.addEventListener('click', event => {
      if (event.target === bsDateDialog) {
        bsDateDialog.close();
        return;
      }
      const dayButton = event.target.closest('[data-bs-day]');
      if (!dayButton || dayButton.disabled) return;
      const year = bsCalendarView[0];
      const month = bsCalendarView[1];
      const day = Number(dayButton.dataset.bsDay);
      bsDateValueTarget.value = bsToAdString(String(year) + '-' + String(month).padStart(2, '0') + '-' + String(day).padStart(2, '0'));
      bsDateDisplayTarget.value = day + ' ' + NEPALI_MONTHS[month - 1] + ' ' + year + ' BS';
      bsDateDialog.close();
    });
    bsDateMonth.addEventListener('change', () => {
      bsCalendarView[1] = Number(bsDateMonth.value);
      renderBsCalendar();
    });
    bsDateYear.addEventListener('change', () => {
      bsCalendarView[0] = Number(bsDateYear.value);
      renderBsCalendar();
    });
    bsDateDialog.addEventListener('close', () => bsDateOpener?.focus({ preventScroll: true }));
    loginTab.addEventListener('click', () => setMode('login'));
    registerTab.addEventListener('click', () => setMode('register'));
    welcomeContinue.addEventListener('click', () => {
      welcomeView.hidden = true;
      authView.hidden = false;
      host.classList.add('auth-mode');
      setMode('login');
      loginEmail.focus({ preventScroll: true });
    });
    function setScheduleMode(mode) {
      const appointmentsSelected = mode === 'appointments';
      appointmentsTab.setAttribute('aria-selected', String(appointmentsSelected));
      followupsTab.setAttribute('aria-selected', String(!appointmentsSelected));
      appointmentsList.hidden = !appointmentsSelected;
      followupsList.hidden = appointmentsSelected;
      const sectionTop = pageContent.scrollTop + upcomingSection.getBoundingClientRect().top - pageContent.getBoundingClientRect().top;
      pageContent.scrollTo({ top: sectionTop, behavior: 'smooth' });
    }
    appointmentsTab.addEventListener('click', () => setScheduleMode('appointments'));
    followupsTab.addEventListener('click', () => setScheduleMode('followups'));
    function scheduleCalendarDate(isoDate) {
      const [year, month, day] = isoDate.split('-').map(Number);
      return new Date(year, month - 1, day);
    }
    function scheduleRelativeDay(offset) {
      if (offset === 0) return 'Today';
      if (offset < 0) return `${Math.abs(offset)} ${Math.abs(offset) === 1 ? 'day' : 'days'} ago`;
      return `In ${offset} ${offset === 1 ? 'day' : 'days'}`;
    }
    function createAgendaItem(record, kind, index, grouped = false, homeCard = false, scheduleCard = false) {
      const item = document.createElement('article');
      item.className = `agenda-item${grouped ? ' grouped' : ''}${homeCard ? ' home-agenda-item' : ''}${scheduleCard ? ' schedule-agenda-item' : ''}`;
      if (homeCard && index === 1) item.classList.add('home-next-item');
      const date = scheduleCalendarDate(record.dateIso);
      const leading = document.createElement('span');
      const scheduleTime = /time not set/i.test(record.time || '') ? 'Time TBD' : (record.time || 'Time TBD');
      leading.className = homeCard || scheduleCard ? 'agenda-time' : 'agenda-index';
      leading.textContent = homeCard ? (record.time || 'Time pending') : scheduleCard ? scheduleTime : String(index).padStart(2, '0');
      leading.setAttribute('aria-label', homeCard || scheduleCard ? `Scheduled time ${scheduleCard && scheduleTime === 'Time TBD' ? 'not set' : (record.time || 'pending')}` : `Item ${index}`);
      const copy = document.createElement('div');
      copy.className = 'agenda-copy';
      const patientName = document.createElement('strong');
      patientName.textContent = record.patient;
      const meta = document.createElement('span');
      meta.className = 'agenda-meta';
      meta.textContent = homeCard
        ? formatBsDate(date)
        : scheduleCard
          ? `${formatBsDate(date)} · ${scheduleRelativeDay(record.day)}`
          : `${record.time} · ${scheduleRelativeDay(record.day)}`;
      if (homeCard || scheduleCard) {
        const titleRow = document.createElement('div');
        titleRow.className = 'agenda-title-row';
        titleRow.append(patientName);
        if (homeCard && index === 1) {
          const nextLabel = document.createElement('span');
          nextLabel.className = 'home-next-label';
          nextLabel.textContent = 'Next';
          nextLabel.setAttribute('aria-label', 'Next upcoming item');
          titleRow.append(nextLabel);
        }
        if (scheduleCard) {
          const status = document.createElement('span');
          const statusText = record.status || (kind === 'Appointment' ? 'Scheduled' : 'Upcoming');
          const statusTone = /missed|overdue/i.test(statusText)
            ? 'attention'
            : /arrived|caught/i.test(statusText)
              ? 'complete'
              : /scheduled|upcoming/i.test(statusText)
                ? 'planned'
                : 'neutral';
          status.className = `schedule-status-badge is-${statusTone}`;
          status.textContent = statusText;
          titleRow.append(status);
        }
        copy.append(titleRow, meta);
      } else {
        copy.append(patientName, meta);
      }

      const view = document.createElement('button');
      view.className = `view-button${homeCard ? ' home-view-button' : ''}${scheduleCard ? ' schedule-view-button' : ''}`;
      view.type = 'button';
      view.textContent = homeCard || scheduleCard ? 'Details' : 'Detail';
      if (homeCard || scheduleCard) view.innerHTML = 'Details <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14m-6-6 6 6-6 6"/></svg>';
      view.setAttribute('aria-label', `Open ${kind.toLowerCase()} details for ${record.patient}: ${record.title} on ${formatBsDate(date)}`);
      view.dataset.viewItem = '';
      view.dataset.kind = kind;
      view.dataset.title = record.title;
      view.dataset.patient = record.patient;
      view.dataset.date = formatBsDate(date);
      view.dataset.time = record.time;
      view.dataset.status = record.status;
      view.dataset.clinic = record.clinicName;
      view.dataset.details = record.details;
      item.append(leading, copy, view);
      return item;
    }
    function createSkeletonBlock(className) {
      const block = document.createElement('span');
      block.className = `skeleton ${className}`;
      block.setAttribute('aria-hidden', 'true');
      return block;
    }
    function createAgendaSkeleton(homeCard = false, scheduleCard = false) {
      const card = document.createElement('article');
      card.className = `agenda-item skeleton-card${homeCard ? ' home-agenda-item' : ''}${scheduleCard ? ' schedule-agenda-item' : ''}`;
      card.setAttribute('aria-hidden', 'true');
      const index = createSkeletonBlock(homeCard || scheduleCard ? 'skeleton-time' : 'skeleton-circle');
      const copy = document.createElement('div');
      copy.className = 'skeleton-copy';
      copy.append(createSkeletonBlock('skeleton-line medium'), createSkeletonBlock('skeleton-line short'));
      const actionClass = homeCard ? 'skeleton-home-action' : scheduleCard ? 'skeleton-schedule-action' : '';
      card.append(index, copy, createSkeletonBlock(`skeleton-action${actionClass ? ` ${actionClass}` : ''}`));
      return card;
    }
    function renderAgendaSkeleton(list, label, count = 5, homeCard = false, scheduleCard = false) {
      list.setAttribute('aria-busy', 'true');
      const status = document.createElement('span');
      status.className = 'visually-hidden';
      status.textContent = `Loading ${label}…`;
      list.replaceChildren(status, ...Array.from({ length: count }, () => createAgendaSkeleton(homeCard, scheduleCard)));
    }
    function renderCountSkeleton(node, width = '14px') {
      node.setAttribute('aria-busy', 'true');
      const skeleton = createSkeletonBlock('skeleton-inline');
      skeleton.style.width = width;
      node.replaceChildren(skeleton);
    }
    function renderAgenda(list, records, kind, groupByDate = false, homeCard = false, scheduleCard = false) {
      list.removeAttribute('aria-busy');
      if (!groupByDate) {
        list.replaceChildren(...records.map((record, index) => createAgendaItem(record, kind, index + 1, false, homeCard, scheduleCard)));
        return;
      }
      const weekRecords = records.filter(record => record.day >= 0 && record.day <= record.daysRemainingInWeek);
      const recordIndexes = new Map(weekRecords.map((record, index) => [record, index + 1]));
      const todayRecords = weekRecords.filter(record => record.day === 0);
      const remainingRecords = weekRecords.filter(record => record.day > 0);
      const groups = [
        ...(todayRecords.length ? [{ title: 'Today', records: todayRecords }] : []),
        ...(remainingRecords.length ? [{ title: 'Remaining this week', records: remainingRecords }] : [])
      ];
      const groupSections = groups.map(({ title, records: groupRecords }) => {
        const group = document.createElement('section');
        group.className = 'agenda-date-group';
        group.setAttribute('aria-label', title);
        const heading = document.createElement('div');
        heading.className = 'agenda-group-heading';
        const headingCopy = document.createElement('div');
        headingCopy.className = 'agenda-group-copy';
        const day = document.createElement('strong');
        day.textContent = title;
        headingCopy.append(day);
        const count = document.createElement('span');
        count.className = 'agenda-group-count';
        count.textContent = groupRecords.length;
        count.setAttribute('aria-label', `${groupRecords.length} ${kind === 'Appointment' ? 'appointments' : 'follow-ups'}`);
        heading.append(headingCopy, count);
        group.append(heading, ...groupRecords.map(record => createAgendaItem(record, kind, recordIndexes.get(record), true, homeCard, scheduleCard)));
        return group;
      });
      list.replaceChildren(...groupSections);
    }
    function visibleScheduleGroups(selectedLinkId) {
      return scheduleGroups.filter(group => group.clinic.linkId === selectedLinkId);
    }
    function visibleScheduleCounts(selectedLinkId) {
      const groups = selectedLinkId ? visibleScheduleGroups(selectedLinkId) : scheduleGroups;
      const aggregate = key => Object.fromEntries(['all', 'today', 'week', 'upcoming', 'missed'].map(period => [
        period,
        groups.reduce((sum, group) => sum + (group.counts[key]?.[period] || 0), 0),
      ]));
      return {
        appointments: aggregate('appointments'),
        followUps: aggregate('followUps'),
      };
    }
    function renderClinicFilters() {
      const filters = [homeClinicFilters, scheduleClinicFilters];
      const options = scheduleClinics;
      const defaultClinicId = options[0]?.linkId || '';
      if (!options.some(clinic => clinic.linkId === selectedHomeClinicId)) selectedHomeClinicId = defaultClinicId;
      if (!options.some(clinic => clinic.linkId === selectedScheduleClinicId)) selectedScheduleClinicId = defaultClinicId;
      filters.forEach((host, hostIndex) => {
        const selectedLinkId = hostIndex === 0 ? selectedHomeClinicId : selectedScheduleClinicId;
        host.replaceChildren();
        host.hidden = scheduleClinics.length === 0;
        options.forEach(clinic => {
          const button = document.createElement('button');
          button.type = 'button';
          button.className = 'filter-chip clinic-filter-chip';
          button.textContent = clinic.clinicName;
          button.setAttribute('aria-pressed', String(selectedLinkId === clinic.linkId));
          button.addEventListener('click', () => {
            if (hostIndex === 0) selectedHomeClinicId = clinic.linkId;
            else selectedScheduleClinicId = clinic.linkId;
            renderClinicFilters();
            renderFullSchedule();
          });
          host.append(button);
        });
      });
    }
    function renderScheduleOverview() {
      const selectedGroup = visibleScheduleGroups(selectedScheduleClinicId)[0];
      const counts = visibleScheduleCounts(selectedScheduleClinicId);
      const hasScheduleData = scheduleStatus === 'ready';
      const overviewValues = [
        ['#schedule-overview-today-count', counts.followUps.today || 0],
        ['#schedule-overview-attention-count', counts.followUps.missed || 0],
      ];
      overviewValues.forEach(([selector, value]) => {
        const target = root.querySelector(selector);
        if (scheduleStatus === 'loading') renderCountSkeleton(target, '24px');
        else {
          target.removeAttribute('aria-busy');
          target.textContent = hasScheduleData ? value : '—';
        }
      });
      const dateNote = root.querySelector('#schedule-overview-date');
      dateNote.textContent = selectedGroup?.today && hasScheduleData
        ? formatBsDate(scheduleCalendarDate(selectedGroup.today))
        : scheduleStatus === 'error'
          ? 'Schedule unavailable'
          : 'Clinic date';
    }
    function renderFullSchedule() {
      const clinicGroups = visibleScheduleGroups(selectedScheduleClinicId);
      const records = clinicGroups.flatMap(group => group.followups);
      const isMissed = record => /missed|overdue/i.test(record.status);
      const derivedCounts = {
        all: records.length,
        today: records.filter(record => record.day === 0 && !isMissed(record)).length,
        week: records.filter(record => record.day >= 0 && record.day <= record.daysRemainingInWeek && !isMissed(record)).length,
        upcoming: records.filter(record => record.day > record.daysRemainingInWeek && !isMissed(record)).length,
        missed: records.filter(isMissed).length
      };
      const scopedCounts = visibleScheduleCounts(selectedScheduleClinicId);
      const counts = scopedCounts.followUps || derivedCounts;
      const hasScheduleData = scheduleStatus === 'ready' || scheduleStatus === 'no-clinics';
      const visibleCounts = hasScheduleData
        ? counts
        : { all: '—', today: '—', week: '—', upcoming: '—', missed: '—' };
      const countTargets = [
        ...Object.entries(visibleCounts).map(([filter, count]) => [`#schedule-filter-${filter}-count`, count]),
      ];
      countTargets.forEach(([selector, count]) => {
        const target = root.querySelector(selector);
        if (scheduleStatus === 'loading') {
          const width = target.classList.contains('chip-count') ? '14px' : '24px';
          renderCountSkeleton(target, width);
        } else {
          target.removeAttribute('aria-busy');
          target.textContent = count;
        }
      });

      renderScheduleOverview();
      const rangeLabels = { all: 'All dates', today: 'Today', week: 'This week', upcoming: 'Upcoming', missed: 'Missed' };
      root.querySelector('#schedule-date-range-label').textContent = rangeLabels[activeScheduleFilter] || 'All dates';
      renderScheduleState();
      renderHomeSchedule();
      if (!hasScheduleData) {
        if (scheduleStatus === 'loading') {
          renderAgendaSkeleton(scheduleFollowupsList, 'follow-ups', 5, false, true);
          renderCountSkeleton(root.querySelector('#schedule-results-count'), '72px');
        } else {
          scheduleFollowupsList.removeAttribute('aria-busy');
          scheduleFollowupsList.replaceChildren();
          root.querySelector('#schedule-results-count').removeAttribute('aria-busy');
          root.querySelector('#schedule-results-count').textContent = '';
        }
        return;
      }

      const filtered = records.filter(record => {
        const matchesFilter = activeScheduleFilter === 'all'
          || (activeScheduleFilter === 'today' && record.day === 0 && !isMissed(record))
          || (activeScheduleFilter === 'week' && record.day >= 0 && record.day <= record.daysRemainingInWeek && !isMissed(record))
          || (activeScheduleFilter === 'upcoming' && record.day > record.daysRemainingInWeek && !isMissed(record))
          || (activeScheduleFilter === 'missed' && isMissed(record));
        return matchesFilter;
      });
      const list = scheduleFollowupsList;
      root.querySelector('#schedule-results-title').textContent = 'Follow-ups';
      root.querySelector('#schedule-results-count').removeAttribute('aria-busy');
      root.querySelector('#schedule-results-count').textContent = `${filtered.length} ${filtered.length === 1 ? 'record' : 'records'}`;
      renderAgenda(list, filtered, 'Follow-up', false, false, true);
      if (!filtered.length) {
        const heading = activeScheduleFilter === 'missed' ? 'No missed follow-ups' : 'No follow-ups in this range';
        const note = activeScheduleFilter === 'missed'
          ? 'You have no follow-ups marked as missed.'
          : 'Try another date range to find follow-ups.';
        list.append(createScheduleEmptyState(heading, note, true));
      }
    }
    function renderScheduleState() {
      scheduleStatePanel.replaceChildren();
      if (scheduleStatus === 'ready' || scheduleStatus === 'idle' || scheduleStatus === 'no-clinics' || scheduleStatus === 'loading') {
        scheduleStatePanel.hidden = true;
        return;
      }
      scheduleStatePanel.hidden = false;
      const message = document.createElement('span');
      message.textContent = scheduleStatus === 'no-clinics'
        ? 'No active, ready clinic staff link is available. Ask the clinic admin to check your Staff link.'
        : scheduleErrorMessage && !/choose one of your active clinic links/i.test(scheduleErrorMessage)
          ? scheduleErrorMessage
          : 'Follow-ups could not be loaded. Try again.';
      scheduleStatePanel.append(message);
      if (scheduleStatus === 'error' || scheduleStatus === 'no-clinics') {
        const retry = document.createElement('button');
        retry.type = 'button';
        retry.className = 'schedule-retry';
        retry.textContent = 'Try again';
        retry.addEventListener('click', () => {
          if (doctorScheduleUser) void loadDoctorClinicsAndSchedule(doctorScheduleUser);
        });
        scheduleStatePanel.append(retry);
      }
    }
    function renderHomeSchedule() {
      homeStatePanel.replaceChildren();
      homeStatePanel.hidden = scheduleStatus !== 'error';
      if (scheduleStatus === 'loading') {
        renderAgendaSkeleton(appointmentsList, 'appointments', 5, true);
        renderAgendaSkeleton(followupsList, 'follow-ups', 5, true);
        renderCountSkeleton(root.querySelector('#appointments-count'));
        renderCountSkeleton(root.querySelector('#followups-count'));
        renderCountSkeleton(root.querySelector('#home-today-appointments'), '24px');
        renderCountSkeleton(root.querySelector('#home-today-followups'), '24px');
        return;
      }
      if (scheduleStatus === 'error') {
        const message = document.createElement('span');
        message.textContent = scheduleErrorMessage && !/choose one of your active clinic links/i.test(scheduleErrorMessage)
            ? scheduleErrorMessage
            : 'Your Home schedule could not be loaded. Try again.';
        homeStatePanel.append(message);
        if (scheduleStatus === 'error') {
          const retry = document.createElement('button');
          retry.type = 'button';
          retry.className = 'schedule-retry';
          retry.textContent = 'Try again';
          retry.addEventListener('click', () => {
            if (doctorScheduleUser) void loadDoctorClinicsAndSchedule(doctorScheduleUser);
          });
          homeStatePanel.append(retry);
        }
        appointmentsList.removeAttribute('aria-busy');
        followupsList.removeAttribute('aria-busy');
        appointmentsList.replaceChildren();
        followupsList.replaceChildren();
        root.querySelector('#appointments-count').removeAttribute('aria-busy');
        root.querySelector('#followups-count').removeAttribute('aria-busy');
        root.querySelector('#home-today-appointments').removeAttribute('aria-busy');
        root.querySelector('#home-today-followups').removeAttribute('aria-busy');
        root.querySelector('#appointments-count').textContent = '—';
        root.querySelector('#followups-count').textContent = '—';
        root.querySelector('#home-today-appointments').textContent = '—';
        root.querySelector('#home-today-followups').textContent = '—';
        return;
      }
      const groups = visibleScheduleGroups(selectedHomeClinicId);
      const timeInMinutes = value => {
        const match = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec(value || '');
        if (!match) return Number.POSITIVE_INFINITY;
        return ((Number(match[1]) % 12) + (/PM/i.test(match[3]) ? 12 : 0)) * 60 + Number(match[2]);
      };
      const upcoming = records => records
        .filter(record => record.day >= 0 && record.day <= record.daysRemainingInWeek && !/missed|overdue/i.test(record.status))
        .sort((a, b) => {
          const dayOrder = a.day - b.day;
          if (dayOrder) return dayOrder;
          const aTime = timeInMinutes(a.time);
          const bTime = timeInMinutes(b.time);
          return aTime === bTime ? 0 : aTime < bTime ? -1 : 1;
        });
      const appointments = groups.flatMap(group => upcoming(group.appointments));
      const followups = groups.flatMap(group => upcoming(group.followups));
      renderAgenda(appointmentsList, appointments, 'Appointment', true, true);
      renderAgenda(followupsList, followups, 'Follow-up', true, true);
      if (!appointments.length) appointmentsList.append(createScheduleEmptyState('No appointments this week', 'Newly scheduled appointments will appear here.'));
      if (!followups.length) followupsList.append(createScheduleEmptyState('No follow-ups this week', 'Newly scheduled follow-ups will appear here.'));
      const appointmentCount = root.querySelector('#appointments-count');
      const followupCount = root.querySelector('#followups-count');
      const todayAppointments = root.querySelector('#home-today-appointments');
      const todayFollowups = root.querySelector('#home-today-followups');
      appointmentCount.textContent = appointments.length;
      followupCount.textContent = followups.length;
      todayAppointments.textContent = appointments.filter(record => record.day === 0).length;
      todayFollowups.textContent = followups.filter(record => record.day === 0).length;
      todayAppointments.removeAttribute('aria-busy');
      todayFollowups.removeAttribute('aria-busy');
      appointmentCount.removeAttribute('aria-busy');
      followupCount.removeAttribute('aria-busy');
    }
    function createScheduleEmptyState(title, description, scheduleStyle = false) {
      const empty = document.createElement('div');
      empty.className = `home-empty-state${scheduleStyle ? ' schedule-empty-state' : ''}`;
      const icon = document.createElement('span');
      icon.className = 'home-empty-icon';
      icon.setAttribute('aria-hidden', 'true');
      icon.innerHTML = '<svg viewBox="0 0 24 24"><rect x="4" y="5.5" width="16" height="15" rx="2.5"/><path d="M8 3.5v4M16 3.5v4M4 10h16M8 14h.01M12 14h.01M16 14h.01"/></svg>';
      const copy = document.createElement('div');
      copy.className = 'home-empty-copy';
      const heading = document.createElement('strong'); heading.textContent = title;
      const note = document.createElement('span'); note.textContent = description;
      copy.append(heading, note);
      empty.append(icon, copy);
      return empty;
    }
    renderHomeSchedule();
    renderFullSchedule();
    root.querySelectorAll('[data-schedule-filter]').forEach(button => button.addEventListener('click', () => {
      activeScheduleFilter = button.dataset.scheduleFilter;
      root.querySelectorAll('[data-schedule-filter]').forEach(filterButton => filterButton.setAttribute('aria-pressed', String(filterButton === button)));
      renderFullSchedule();
    }));

    const doctorMobileModules = initializeDoctorModules(root, doctorApiRequest);

    function addPageRefreshButton(header, page, label) {
      if (!header) return null;
      const button = document.createElement('button');
      button.className = 'page-refresh-button';
      button.type = 'button';
      button.title = `Refresh ${label} data`;
      button.setAttribute('aria-label', `Refresh ${label} data`);
      button.textContent = 'Refresh';
      if (header.classList.contains('page-header')) header.classList.add('has-refresh-control');
      header.append(button);
      button.addEventListener('click', async () => {
        if (button.disabled) return;
        const user = activeDoctorUser;
        button.disabled = true;
        button.classList.add('is-refreshing');
        button.setAttribute('aria-busy', 'true');
        button.setAttribute('aria-label', `Refreshing ${label} data`);
        button.textContent = 'Refreshing…';
        try {
          if (!user) throw new Error('Your sign-in has expired. Sign in again to refresh this page.');
          if (page === 'home' || page === 'schedule') {
            await loadDoctorClinicsAndSchedule(user, { preserveSelection: true });
          } else if (page === 'profile') {
            const profile = await doctorProfileRequest(user, '/v1/doctor/profile', 'GET');
            if (activeDoctorUser === user) renderDoctorProfile(profile);
          } else {
            await doctorMobileModules.refreshPage(page);
          }
        } catch (error) {
          showNotice(error instanceof Error ? error.message : `${label} could not be refreshed. Try again.`);
        } finally {
          button.disabled = false;
          button.classList.remove('is-refreshing');
          button.removeAttribute('aria-busy');
          button.setAttribute('aria-label', `Refresh ${label} data`);
          button.textContent = 'Refresh';
        }
      });
      return button;
    }

    addPageRefreshButton(dashboardHeader, 'home', 'Home');
    addPageRefreshButton(root.querySelector('#schedule-page .page-header'), 'schedule', 'Schedule');
    addPageRefreshButton(root.querySelector('#cases-page .cases-page-heading'), 'cases', 'Cases');
    addPageRefreshButton(profilePage.querySelector('.profile-page-heading'), 'profile', 'Profile');
    addPageRefreshButton(root.querySelector('#earnings-page .page-header'), 'earnings', 'Salary slip history');

    function showPage(requestedPage) {
      const page = requestedPage;
      appView.classList.toggle('profile-detail-open', page === 'earnings');
      if (page !== 'patients') doctorMobileModules.resetPatientDetail();
      if (page !== 'cases') doctorMobileModules.resetCaseDetail();
      const navPage = page === 'earnings' ? 'profile' : page;
      const button = root.querySelector(`[data-page="${navPage}"]`);
      if (!button) return;
      activeContentPage = page;
      const name = page === 'earnings' ? 'Salary slip history' : button.getAttribute('aria-label') || button.textContent.trim();
      pageContent.scrollTop = 0;
      root.querySelectorAll('.nav-item').forEach(item => item.removeAttribute('aria-current'));
      button.setAttribute('aria-current', 'page');
      const isHome = page === 'home';
      homeDashboard.hidden = !isHome;
      Object.entries(pages).forEach(([key, section]) => { section.hidden = key !== page; });
      if (page === 'profile') setProfileView('overview');
      document.title = `Care workspace — ${name}`;
      if (page === 'home') selectedHomeClinicId = scheduleClinics[0]?.linkId || '';
      if (page === 'schedule') selectedScheduleClinicId = scheduleClinics[0]?.linkId || '';
      if (page === 'home' || page === 'schedule') {
        renderClinicFilters();
        renderFullSchedule();
      }
      if (page === 'patients' || page === 'cases' || page === 'earnings') doctorMobileModules.activatePage(page);
    }
    salaryBackButton.addEventListener('click', () => showPage('profile'));
    salaryHistoryButton.addEventListener('click', () => showPage('earnings'));
    root.querySelectorAll('.nav-item').forEach(button => button.addEventListener('click', () => showPage(button.dataset.page)));
    root.querySelectorAll('[data-open-page]').forEach(button => button.addEventListener('click', () => showPage(button.dataset.openPage)));
    function setSheetExpanded(expanded) {
      detailSheet.classList.toggle('expanded', expanded);
      sheetHandle.setAttribute('aria-expanded', String(expanded));
      sheetHandle.setAttribute('aria-label', expanded ? 'Collapse details panel' : 'Expand details panel');
    }
    function openDetails(button) {
      lastViewTrigger = button;
      root.querySelector('#sheet-type').textContent = button.dataset.kind;
      root.querySelector('#sheet-title').textContent = button.dataset.title;
      const fallbackFields = [
        { label: 'Patient', value: button.dataset.patient },
        { label: 'Status', value: button.dataset.status },
        { label: 'Date', value: button.dataset.date },
        { label: 'Time', value: button.dataset.time }
      ];
      const fieldValues = ['patient', 'status', 'date', 'time'];
      fieldValues.forEach((key, index) => {
        const number = index + 1;
        root.querySelector(`#sheet-label-${number}`).textContent = button.dataset[`field${number}Label`] || fallbackFields[index].label;
        root.querySelector(`#sheet-${key}`).textContent = button.dataset[`field${number}Value`] || fallbackFields[index].value || '—';
      });
      const avatarName = button.dataset.patient || (button.dataset.field1Label === 'Patient' ? button.dataset.field1Value : '');
      const sheetAvatar = root.querySelector('#sheet-avatar');
      sheetAvatar.hidden = !avatarName;
      sheetAvatar.textContent = avatarName ? avatarName.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase() : '';
      root.querySelector('#sheet-note-title').textContent = button.dataset.noteTitle || 'Details';
      sheetClinicName.textContent = button.dataset.clinic || '—';
      root.querySelector('#sheet-details-copy').textContent = button.dataset.details;
      detailSheet.querySelector('.sheet-scroll').scrollTop = 0;
      setSheetExpanded(false);
      sheetBackdrop.hidden = false;
      host.classList.add('sheet-open');
      requestAnimationFrame(() => sheetBackdrop.classList.add('open'));
      sheetClose.focus({ preventScroll: true });
    }
    function closeDetails() {
      sheetBackdrop.classList.remove('open');
      host.classList.remove('sheet-open');
      setSheetExpanded(false);
      window.setTimeout(() => {
        if (!sheetBackdrop.classList.contains('open')) {
          sheetBackdrop.hidden = true;
          if (lastViewTrigger?.isConnected) lastViewTrigger.focus({ preventScroll: true });
        }
      }, 260);
    }
    root.addEventListener('click', event => {
      const button = event.target instanceof Element ? event.target.closest('[data-view-item]') : null;
      if (button) openDetails(button);
    });
    sheetClose.addEventListener('click', closeDetails);
    sheetBackdrop.addEventListener('click', event => {
      if (event.target === sheetBackdrop) closeDetails();
    });
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && !sheetBackdrop.hidden) closeDetails();
    });
    sheetHandle.addEventListener('pointerdown', event => {
      dragStartY = event.clientY;
      sheetHandle.setPointerCapture(event.pointerId);
    });
    sheetHandle.addEventListener('pointerup', event => {
      if (dragStartY === null) return;
      const distance = event.clientY - dragStartY;
      dragStartY = null;
      if (Math.abs(distance) > 35) {
        lastHandleDragAt = Date.now();
        if (distance < 0) setSheetExpanded(true);
        else if (detailSheet.classList.contains('expanded')) setSheetExpanded(false);
        else closeDetails();
      }
    });
    sheetHandle.addEventListener('pointercancel', () => { dragStartY = null; });
    sheetHandle.addEventListener('click', () => {
      if (Date.now() - lastHandleDragAt < 400) return;
      setSheetExpanded(!detailSheet.classList.contains('expanded'));
    });
    detailSheet.addEventListener('keydown', event => {
      if (event.key !== 'Tab') return;
      const focusable = [...detailSheet.querySelectorAll('button,[tabindex="0"]')];
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && root.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && root.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    });
    const hour = now.getHours();
    const timeGreeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
    const fallbackDoctorName = 'Doctor profile';
    root.querySelector('#home-greeting').textContent = timeGreeting;
    root.querySelector('#doctor-name').textContent = fallbackDoctorName;
    root.querySelector('#home-date').textContent = `${new Intl.DateTimeFormat('en', { weekday: 'long' }).format(now)} · ${formatBsDate(now)}`;
    function setAuthMessage(message, kind = 'error') {
      authMessage.textContent = message;
      authMessage.dataset.state = kind;
      authMessage.hidden = !message;
    }
    function showAuthLoading(message, startup = false) {
      authLoadingFocus = root.activeElement;
      authLoadingMessage.textContent = message;
      authLoading.classList.toggle('startup-loading', startup);
      authLoading.classList.toggle('sajilo-startup-surface', startup);
      host.setAttribute('aria-busy', 'true');
      authLoading.hidden = false;
      authLoading.focus({ preventScroll: true });
    }
    function hideAuthLoading(focusTarget = authLoadingFocus) {
      authLoading.hidden = true;
      host.removeAttribute('aria-busy');
      authLoadingFocus = null;
      if (focusTarget && !focusTarget.closest('[hidden]')) focusTarget.focus({ preventScroll: true });
    }
    authLoading.addEventListener('keydown', event => {
      if (event.key === 'Tab' || event.key === 'Escape') event.preventDefault();
    });
    async function doctorAuthContext() {
      if (!doctorAuthContextPromise) {
        doctorAuthContextPromise = (async () => {
          const config = window.DENTAL_OS_BROWSER_CONFIG;
          if (config?.flavor !== 'staging' || !config.firebase || !config.apiBaseUrl) {
            throw new Error('Doctor sign-in is available in the staging flavor.');
          }
          const [appSdk, authSdk] = await Promise.all([
            import('https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js'),
            import('https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js'),
          ]);
          const app = appSdk.getApps().find(item => item.options.projectId === config.firebase.projectId)
            ?? appSdk.initializeApp(config.firebase);
          const auth = authSdk.getAuth(app);
          try {
            await authSdk.setPersistence(auth, authSdk.browserLocalPersistence);
          } catch {
            throw new Error('This browser could not save your sign-in. Enable site storage and try again.');
          }
          return { appSdk, authSdk, auth, config };
        })().catch(error => {
          doctorAuthContextPromise = null;
          throw error;
        });
      }
      return doctorAuthContextPromise;
    }
    async function doctorApiRequest(user, path, method = 'GET', body) {
      const { config } = await doctorAuthContext();
      const headers = { Accept: 'application/json', Authorization: `Bearer ${await user.getIdToken()}` };
      const options = { method, headers, cache: 'no-store' };
      if (body !== undefined) {
        headers['Content-Type'] = 'application/json';
        options.body = JSON.stringify(body);
      }
      const response = await fetch(new URL(path, config.apiBaseUrl), options);
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(payload?.error?.message || 'Your doctor profile could not be reached. Try again shortly.');
      }
      if (!payload || typeof payload !== 'object') {
        throw new Error('The doctor service returned an incomplete response. Try again.');
      }
      return payload;
    }
    async function doctorProfileRequest(user, path, method, body) {
      const payload = await doctorApiRequest(user, path, method, body);
      if (typeof payload.profile?.fullName !== 'string') {
        throw new Error('The doctor profile response was incomplete. Try again.');
      }
      return payload.profile;
    }
    function scheduleDayOffset(isoDate, todayIso) {
      return Math.round((Date.parse(`${isoDate}T00:00:00Z`) - Date.parse(`${todayIso}T00:00:00Z`)) / 86400000);
    }
    function scheduleTimeFromMinute(minute) {
      const hour24 = Math.floor(minute / 60);
      const hour12 = hour24 % 12 || 12;
      const mins = String(minute % 60).padStart(2, '0');
      return `${hour12}:${mins} ${hour24 < 12 ? 'AM' : 'PM'}`;
    }
    function scheduleTimeFromStored(value) {
      const match = typeof value === 'string' && /^(\d{1,2}):(\d{2})/.exec(value);
      if (!match) return 'Time not set';
      return scheduleTimeFromMinute(Number(match[1]) * 60 + Number(match[2]));
    }
    function dateInTimezone(timeZone) {
      const formatter = new Intl.DateTimeFormat('en-CA', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      });
      const parts = Object.fromEntries(formatter.formatToParts(new Date()).map(part => [part.type, part.value]));
      return `${parts.year}-${parts.month}-${parts.day}`;
    }
    function shiftScheduleDate(value, days) {
      const date = new Date(`${value}T00:00:00Z`);
      date.setUTCDate(date.getUTCDate() + days);
      return date.toISOString().slice(0, 10);
    }
    async function readScheduleForClinic(user, clinic) {
      let today;
      try {
        today = dateInTimezone(clinic.timezone || 'UTC');
      } catch {
        today = dateInTimezone('UTC');
      }
      const params = new URLSearchParams({
        linkId: clinic.linkId,
        startDate: shiftScheduleDate(today, -30),
        endDate: shiftScheduleDate(today, 180),
      });
      const payload = await doctorApiRequest(user, `/v1/doctor/schedule?${params.toString()}`);
      const response = payload.schedule;
      const clinics = Array.isArray(response?.clinics) ? response.clinics : [response];
      const schedule = clinics.find(item => item?.clinic?.linkId === clinic.linkId) || clinics[0];
      if (!schedule?.clinic || !Array.isArray(schedule.appointments) || !Array.isArray(schedule.followUps)) {
        throw new Error('The schedule response was incomplete. Try again.');
      }
      return schedule;
    }
    function mapDoctorSchedule(schedule) {
      const clinics = Array.isArray(schedule.clinics) ? schedule.clinics : [schedule];
      return clinics.map(clinicSchedule => {
        const todayIso = clinicSchedule.today;
        const clinic = clinicSchedule.clinic;
        const daysRemainingInWeek = 6 - new Date(`${todayIso}T00:00:00Z`).getUTCDay();
        const shared = {
          linkId: clinic.linkId,
          clinicName: clinic.clinicName,
          timezone: clinicSchedule.timezone,
          today: todayIso,
          daysRemainingInWeek,
          counts: clinicSchedule.counts,
        };
        const appointments = (Array.isArray(clinicSchedule.appointments) ? clinicSchedule.appointments : []).map(record => {
          const day = scheduleDayOffset(record.appointmentDate, todayIso);
          return {
            ...shared,
            day,
            dateIso: record.appointmentDate,
            time: scheduleTimeFromMinute(record.startMinute),
            title: record.reason || 'Appointment',
            patient: record.patientName,
            status: record.status === 'arrived' ? 'Arrived' : record.status === 'no_show' ? 'Missed' : day < 0 ? 'Overdue' : 'Scheduled',
            details: record.reason || 'Scheduled appointment.',
          };
        });
        const followups = (Array.isArray(clinicSchedule.followUps) ? clinicSchedule.followUps : []).map(record => {
          const day = scheduleDayOffset(record.dueOn, todayIso);
          return {
            ...shared,
            day,
            dateIso: record.dueOn,
            time: scheduleTimeFromStored(record.dueTime),
            title: 'Follow-up',
            patient: record.patientName,
            status: record.status === 'caught' ? 'Caught' : record.status === 'missed' ? 'Missed' : day < 0 ? 'Overdue' : 'Upcoming',
            details: record.reason || 'Follow-up review.',
          };
        });
        return { clinic, today: todayIso, counts: clinicSchedule.counts, appointments, followups };
      });
    }
    async function loadDoctorSchedule(user) {
      const requestVersion = ++scheduleRequestVersion;
      scheduleStatus = 'loading';
      scheduleErrorMessage = '';
      scheduleGroups = [];
      renderFullSchedule();
      try {
        let clinics;
        try {
          const params = new URLSearchParams({ linkId: 'all' });
          const payload = await doctorApiRequest(user, `/v1/doctor/schedule?${params.toString()}`);
          clinics = payload.schedule?.clinics;
          if (!Array.isArray(clinics)) throw new Error('The schedule response was incomplete. Try again.');
        } catch (error) {
          if (!/choose one of your active clinic links/i.test(error instanceof Error ? error.message : '')) throw error;
          clinics = await Promise.all(scheduleClinics.map(clinic => readScheduleForClinic(user, clinic)));
        }
        if (requestVersion !== scheduleRequestVersion) return;
        scheduleGroups = mapDoctorSchedule({ clinics });
        scheduleStatus = 'ready';
        scheduleErrorMessage = '';
        renderFullSchedule();
      } catch (error) {
        if (requestVersion !== scheduleRequestVersion) return;
        scheduleStatus = 'error';
        scheduleErrorMessage = error instanceof Error ? error.message : 'Your doctor schedule could not be loaded. Try again.';
        renderFullSchedule();
      }
    }
    async function loadDoctorClinicsAndSchedule(user, { preserveSelection = false } = {}) {
      const requestVersion = ++scheduleRequestVersion;
      doctorScheduleUser = user;
      scheduleStatus = 'loading';
      scheduleErrorMessage = '';
      scheduleClinics = [];
      scheduleGroups = [];
      if (!preserveSelection) {
        selectedHomeClinicId = '';
        selectedScheduleClinicId = '';
      }
      doctorMobileModules.setClinics(user, []);
      renderClinicFilters();
      renderFullSchedule();
      try {
        const payload = await doctorApiRequest(user, '/v1/doctor/clinics');
        if (requestVersion !== scheduleRequestVersion) return;
        scheduleClinics = Array.isArray(payload.clinics)
          ? payload.clinics.filter(clinic => typeof clinic.linkId === 'string' && typeof clinic.clinicName === 'string')
          : [];
        doctorMobileModules.setClinics(user, scheduleClinics);
        renderClinicFilters();
        if (activeContentPage === 'patients' || activeContentPage === 'cases' || activeContentPage === 'earnings') {
          doctorMobileModules.activatePage(activeContentPage);
        }
        if (scheduleClinics.length === 0) {
          scheduleStatus = 'no-clinics';
          renderFullSchedule();
          return;
        }
        await loadDoctorSchedule(user);
      } catch (error) {
        if (requestVersion !== scheduleRequestVersion) return;
        doctorMobileModules.setClinics(user, []);
        renderClinicFilters();
        scheduleStatus = 'error';
        scheduleErrorMessage = error instanceof Error ? error.message : 'Your clinic links could not be loaded. Try again.';
        renderFullSchedule();
      }
    }
    function withTimeout(promise, message, timeoutMs = 15000) {
      let timeoutId;
      return Promise.race([
        promise,
        new Promise((_, reject) => { timeoutId = window.setTimeout(() => reject(new Error(message)), timeoutMs); }),
      ]).finally(() => window.clearTimeout(timeoutId));
    }
    function initialAuthUser(authSdk, auth) {
      return new Promise((resolve, reject) => {
        let unsubscribe;
        let settled = false;
        let timeoutId;
        const finish = (callback, value) => {
          if (settled) return;
          settled = true;
          window.clearTimeout(timeoutId);
          unsubscribe?.();
          callback(value);
        };
        timeoutId = window.setTimeout(() => finish(reject, new Error('The saved sign-in check timed out. Check your connection, then sign in again.')), 15000);
        unsubscribe = authSdk.onAuthStateChanged(
          auth,
          user => finish(resolve, user),
          error => finish(reject, error),
        );
        if (settled) unsubscribe();
      });
    }
    function friendlyAuthError(error) {
      const code = error && typeof error === 'object' && 'code' in error ? String(error.code) : '';
      if (['auth/invalid-credential', 'auth/user-not-found', 'auth/wrong-password'].includes(code)) return 'Email or password is incorrect.';
      if (code === 'auth/email-already-in-use') return 'This email already has an account. Use that account password to finish setting up the profile.';
      if (code === 'auth/weak-password') return 'Choose a password with at least 8 characters.';
      if (code === 'auth/invalid-email') return 'Enter a valid email address.';
      if (code === 'auth/network-request-failed') return 'The sign-in service could not be reached. Check your connection and retry.';
      return error instanceof Error ? error.message : 'Sign-in could not be completed. Try again.';
    }
    function openApp(profile, user) {
      activeDoctorUser = user;
      renderDoctorProfile(profile);
      setProfileView('overview');
      setProfileMessage('');
      root.querySelector('#login-password').value = '';
      root.querySelector('#register-password').value = '';
      host.classList.add('app-active');
      host.classList.remove('auth-mode');
      welcomeView.hidden = true;
      authView.hidden = true;
      appView.hidden = false;
      showPage('home');
      pageContent.scrollTop = 0;
      void loadDoctorClinicsAndSchedule(user);
    }
    async function restoreDoctorSession() {
      const config = window.DENTAL_OS_BROWSER_CONFIG;
      if (config?.flavor !== 'staging' || !config.firebase || !config.apiBaseUrl) return;
      showAuthLoading('Checking your saved sign-in…', true);
      const minimumSplashDuration = new Promise(resolve => window.setTimeout(resolve, 900));
      const authContextPromise = doctorAuthContext();
      try {
        let authContext;
        try {
          authContext = await withTimeout(authContextPromise, 'The sign-in service took too long to start. Check your connection and try again.');
        } catch (error) {
          if (doctorAuthContextPromise === authContextPromise) doctorAuthContextPromise = null;
          throw error;
        }
        const { authSdk, auth } = authContext;
        const user = await initialAuthUser(authSdk, auth);
        if (!user) return;
        const profile = await withTimeout(doctorProfileRequest(user, '/v1/doctor/profile', 'GET'), 'The saved doctor profile check timed out. Refresh or sign in again.');
        openApp(profile, user);
      } catch (error) {
        welcomeView.hidden = true;
        authView.hidden = false;
        host.classList.add('auth-mode');
        setMode('login');
        setAuthMessage(friendlyAuthError(error));
      } finally {
        await minimumSplashDuration;
        hideAuthLoading();
      }
    }
    root.querySelectorAll('[data-toggle-password]').forEach(button => button.addEventListener('click', () => {
      const input = root.querySelector('#' + button.dataset.togglePassword);
      const visible = input.type === 'password';
      input.type = visible ? 'text' : 'password';
      button.textContent = visible ? 'Hide' : 'Show';
      button.setAttribute('aria-label', `${visible ? 'Hide' : 'Show'} password`);
    }));
    loginForm.addEventListener('submit', async event => {
      event.preventDefault();
      const button = loginForm.querySelector('[type="submit"]');
      setSubmitLoading(button, true, 'Signing in');
      setAuthMessage('');
      try {
        const { authSdk, auth } = await doctorAuthContext();
        const credential = await authSdk.signInWithEmailAndPassword(
          auth,
          root.querySelector('#login-email').value.trim(),
          root.querySelector('#login-password').value,
        );
        const profile = await doctorProfileRequest(credential.user, '/v1/doctor/profile', 'GET');
        openApp(profile, credential.user);
      } catch (error) {
        setAuthMessage(friendlyAuthError(error));
      } finally {
        setSubmitLoading(button, false);
      }
    });
    registerForm.addEventListener('submit', async event => {
      event.preventDefault();
      const button = registerForm.querySelector('[type="submit"]');
      if (!registerDob.value) {
        setAuthMessage('Choose your date of birth in the Bikram Sambat calendar.');
        registerDobOpen.focus({ preventScroll: true });
        return;
      }
      setSubmitLoading(button, true, 'Creating account');
      setAuthMessage('');
      let nextFocus = null;
      try {
        const { authSdk, auth } = await doctorAuthContext();
        const fullName = root.querySelector('#register-name').value.trim().replace(/^Dr\.?\s*/i, '');
        const email = root.querySelector('#register-email').value.trim();
        const password = root.querySelector('#register-password').value;
        const dateOfBirth = root.querySelector('#register-dob').value;
        const experienceYears = Number(root.querySelector('#register-experience').value);
        let credential;
        try {
          credential = await authSdk.createUserWithEmailAndPassword(auth, email, password);
        } catch (error) {
          const code = error && typeof error === 'object' && 'code' in error ? String(error.code) : '';
          if (code !== 'auth/email-already-in-use') throw error;
          // A prior request may have created the Firebase account before the
          // profile API became unavailable. Let the same doctor retry setup.
          credential = await authSdk.signInWithEmailAndPassword(auth, email, password);
        }
        await doctorProfileRequest(credential.user, '/v1/doctor/profile', 'POST', {
          fullName, dateOfBirth, experienceYears,
        });
        await authSdk.signOut(auth);
        loginEmail.value = email;
        loginPassword.value = '';
        root.querySelector('#register-password').value = '';
        registerForm.reset();
        registerDob.value = '';
        registerDobDisplay.value = '';
        setMode('login');
        setAuthMessage(`Your doctor profile was created. Sign in with ${email}.`, 'success');
        nextFocus = loginPassword;
      } catch (error) {
        setAuthMessage(friendlyAuthError(error));
      } finally {
        setSubmitLoading(button, false);
        if (nextFocus) nextFocus.focus({ preventScroll: true });
      }
    });
    function showNotice(message) {
      notice.textContent = message;
      notice.classList.add('visible');
      clearTimeout(noticeTimer);
      noticeTimer = setTimeout(() => notice.classList.remove('visible'), 3200);
    }
    function setProfileMessage(message, kind = 'error') {
      profileEditMessage.textContent = message;
      profileEditMessage.dataset.state = kind;
      profileEditMessage.hidden = !message;
    }
    function setProfileView(view) {
      const editing = view === 'edit';
      profileOverviewView.hidden = editing;
      profileEditView.hidden = !editing;
      appView.classList.toggle('profile-detail-open', editing || activeContentPage === 'earnings');
      pageContent.scrollTop = 0;
      document.title = `Care workspace — ${editing ? 'Edit profile' : 'Profile'}`;
    }
    profileEditButton.addEventListener('click', () => {
      setProfileMessage('');
      setProfileView('edit');
      profilePage.querySelector('#profile-edit-name').focus({ preventScroll: true });
    });
    root.querySelector('#profile-edit-back').addEventListener('click', () => {
      renderDoctorProfile(activeDoctorProfile);
      setProfileMessage('');
      setProfileView('overview');
      profileEditButton.focus({ preventScroll: true });
    });
    profileEditForm.addEventListener('submit', async event => {
      event.preventDefault();
      if (!activeDoctorUser || !activeDoctorProfile) {
        setProfileMessage('Your sign-in has expired. Sign in again to update your profile.');
        return;
      }
      if (!profileDob.value) {
        setProfileMessage('Choose your date of birth in the Bikram Sambat calendar.');
        profileDobOpen.focus({ preventScroll: true });
        return;
      }
      const saveButton = root.querySelector('#profile-save-button');
      setProfileMessage('');
      setSubmitLoading(saveButton, true, 'Saving profile');
      try {
        const updatedProfile = await doctorProfileRequest(activeDoctorUser, '/v1/doctor/profile', 'PATCH', {
          fullName: profilePage.querySelector('#profile-edit-name').value.trim().replace(/^Dr\.?\s*/i, ''),
          dateOfBirth: profileDob.value,
          experienceYears: Number(profilePage.querySelector('#profile-edit-experience').value),
          rowVersion: activeDoctorProfile.rowVersion,
        });
        renderDoctorProfile(updatedProfile);
        setProfileMessage('');
        setProfileView('overview');
        showNotice('Profile updated.');
      } catch (error) {
        setProfileMessage(error instanceof Error ? error.message : 'Your profile could not be saved. Try again.');
      } finally {
        setSubmitLoading(saveButton, false);
      }
    });
    root.querySelector('#profile-signout-button').addEventListener('click', () => {
      profileSignoutMessage.hidden = true;
      profileSignoutMessage.textContent = '';
      profileSignoutDialog.showModal();
    });
    root.querySelector('#profile-signout-cancel').addEventListener('click', () => profileSignoutDialog.close());
    profileSignoutConfirm.addEventListener('click', async () => {
      if (!activeDoctorUser) {
        profileSignoutDialog.close();
        return;
      }
      setSubmitLoading(profileSignoutConfirm, true, 'Signing out');
      profileSignoutMessage.hidden = true;
      profileSignoutMessage.textContent = '';
      const previousEmail = activeDoctorProfile?.email || loginEmail.value;
      try {
        const { authSdk, auth } = await doctorAuthContext();
        await authSdk.signOut(auth);
        profileSignoutDialog.close();
        activeDoctorUser = null;
        activeDoctorProfile = null;
        setProfileView('overview');
        appView.hidden = true;
        host.classList.remove('app-active');
        host.classList.add('auth-mode');
        authView.hidden = false;
        welcomeView.hidden = true;
        setMode('login');
        loginEmail.value = previousEmail;
        loginPassword.value = '';
        setAuthMessage('');
        loginEmail.focus({ preventScroll: true });
      } catch (error) {
        profileSignoutMessage.textContent = friendlyAuthError(error);
        profileSignoutMessage.hidden = false;
        profileSignoutMessage.dataset.state = 'error';
      } finally {
        setSubmitLoading(profileSignoutConfirm, false);
      }
    });
    const pullRefreshIndicator = root.querySelector('#pull-refresh-indicator');
    let pullStart = null;
    let pullDistance = 0;
    function isAtTopOfMobileView() {
      const scrollers = [host.parentElement];
      if (!appView.hidden) scrollers.unshift(pageContent);
      return scrollers.every(scroller => !scroller || scroller.scrollTop <= 0);
    }
    function clearPullRefresh() {
      pullStart = null;
      pullDistance = 0;
      pullRefreshIndicator.hidden = true;
      host.classList.remove('pull-refresh-active');
    }
    root.addEventListener('touchstart', event => {
      if (event.touches.length !== 1 || host.classList.contains('sheet-open') || !isAtTopOfMobileView()) return;
      const origin = event.composedPath().find(node => node instanceof Element);
      if (origin?.closest('button, input, textarea, select, a, [role="button"]')) return;
      const touch = event.touches[0];
      if (touch.clientY > 112) return;
      pullStart = { x: touch.clientX, y: touch.clientY };
      pullDistance = 0;
    }, { passive: true });
    root.addEventListener('touchmove', event => {
      if (!pullStart || event.touches.length !== 1) return clearPullRefresh();
      const touch = event.touches[0];
      const distanceY = touch.clientY - pullStart.y;
      const distanceX = touch.clientX - pullStart.x;
      if (distanceY <= 0 || Math.abs(distanceX) > distanceY || !isAtTopOfMobileView()) return clearPullRefresh();
      pullDistance = distanceY;
      if (distanceY > 8) event.preventDefault();
      if (distanceY >= 18) {
        host.classList.add('pull-refresh-active');
        pullRefreshIndicator.hidden = false;
        pullRefreshIndicator.textContent = distanceY >= 72 ? 'Release to refresh' : 'Pull down to refresh';
      }
    }, { passive: false });
    root.addEventListener('touchend', () => {
      const shouldRefresh = pullStart && pullDistance >= 72;
      clearPullRefresh();
      if (!shouldRefresh) return;
      pullRefreshIndicator.hidden = false;
      pullRefreshIndicator.textContent = 'Refreshing…';
      host.classList.add('pull-refresh-active');
      window.location.reload();
    }, { passive: true });
    root.addEventListener('touchcancel', clearPullRefresh, { passive: true });
    root.querySelectorAll('[data-notice]').forEach(button => button.addEventListener('click', () => showNotice(button.dataset.notice)));
    void restoreDoctorSession();
}

class MobileLoginView extends HTMLElement {
  connectedCallback() {
    if (this.shadowRoot) return;
    const root = this.attachShadow({ mode: 'open' });
    root.innerHTML = '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=Poppins:wght@500;600;700&display=swap"><link rel="stylesheet" href="/mobile-view/styles.css"><div class="pull-refresh-indicator" id="pull-refresh-indicator" role="status" aria-live="polite" hidden>Pull down to refresh</div>' + sourceMarkup;
    const mobileStylesheet = root.querySelector('link[href="/mobile-view/styles.css"]');
    let styleTimeoutId;
    const showStyleError = () => {
      if (this.classList.contains('mobile-styles-ready')) return;
      window.clearTimeout(styleTimeoutId);
      root.innerHTML = '<style>:host{display:grid;min-height:100vh;place-items:center;padding:24px;color:#292a30;font:16px/1.5 system-ui,sans-serif;text-align:center}</style><p role="alert">The mobile workspace styles could not load. Check your connection and reload.</p>';
      this.classList.add('mobile-styles-ready', 'mobile-styles-error');
      this.parentElement?.classList.remove('mobile-booting');
    };
    styleTimeoutId = window.setTimeout(showStyleError, 15000);
    const initialize = () => {
      if (this.classList.contains('mobile-styles-ready')) return;
      window.clearTimeout(styleTimeoutId);
      this.classList.add('mobile-styles-ready');
      initializeSourceMobileView(root, this);
      this.parentElement?.classList.remove('mobile-booting');
    };
    mobileStylesheet.addEventListener('load', initialize, { once: true });
    mobileStylesheet.addEventListener('error', showStyleError, { once: true });
    try {
      if (mobileStylesheet.sheet?.cssRules.length) initialize();
    } catch {
      // The load event remains the authoritative signal if stylesheet rules are not readable here.
    }
  }
}

if (!customElements.get('mobile-login-view')) customElements.define('mobile-login-view', MobileLoginView);
