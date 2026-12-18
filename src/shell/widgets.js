import {adToBs,getMonthData,MAX_BS_YEAR,MIN_BS_YEAR,NEPALI_MONTHS} from '../vendor/nepali-date-utils/index.js';
export function mountWidgets(){
const $=id=>document.getElementById(id);
const [networkStatus,networkLabel,batteryStatus,batteryLabel,nepaliMonthTitle,nepaliCalendarGrid,localClockTime,localClockDate,gregorianMonthTitle,gregorianCalendarGrid]=['network-status','network-label','status-battery','battery-label','nepali-month-title','nepali-calendar-grid','local-clock-time','local-clock-date','gregorian-month-title','gregorian-calendar-grid'].map($);
const batteryLevel=batteryStatus.querySelector('.battery-level');
const initial=adToBs(new Date());let shownBsMonth={year:initial.year,month:initial.month};
let shownGregorianMonth=new Date(new Date().getFullYear(),new Date().getMonth(),1);
const calendarWeekdays=['Su','Mo','Tu','We','Th','Fr','Sa'];
function renderCalendarGrid(container, days, monthLabel, currentMonth, today, monthDayLabel) {
  container.replaceChildren();
  container.setAttribute('aria-label', monthLabel);
  const weekdayLong = calendarWeekdays.map((_, index) => new Intl.DateTimeFormat(undefined, { weekday: 'long' }).format(new Date(2024, 0, 7 + index)));
  calendarWeekdays.forEach((weekday, index) => {
    const heading = document.createElement('span');
    heading.setAttribute('role', 'columnheader');
    heading.setAttribute('aria-label', weekdayLong[index]);
    heading.textContent = weekday;
    container.append(heading);
  });
  for (const day of days) {
    const cell = document.createElement('span');
    cell.setAttribute('role', 'gridcell');
    const isToday = day !== null && currentMonth && day === today;
    cell.setAttribute('aria-selected', String(isToday));
    if (day !== null) {
      cell.textContent = String(day);
      cell.setAttribute('aria-label', monthDayLabel(day));
      if (isToday) cell.className = 'is-today';
    }
    container.append(cell);
  }
}

function renderCalendarWidgets(now) {
  const todayBs = adToBs(now);
  const nepaliName = NEPALI_MONTHS[shownBsMonth.month - 1] || '';
  const bsLabel = `${nepaliName} ${shownBsMonth.year}`;
  nepaliMonthTitle.textContent = bsLabel;
  const bsData = getMonthData(shownBsMonth.year, shownBsMonth.month);
  const bsDays = [
    ...Array(bsData.startDay).fill(null),
    ...Array.from({ length: bsData.totalDays }, (_, index) => index + 1),
  ];
  while (bsDays.length < 42) bsDays.push(null);
  renderCalendarGrid(
    nepaliCalendarGrid,
    bsDays,
    bsLabel,
    shownBsMonth.year === todayBs.year && shownBsMonth.month === todayBs.month,
    todayBs.day,
    (day) => `${day} ${nepaliName} ${shownBsMonth.year}`,
  );
  document.getElementById('bs-month-prev').disabled = shownBsMonth.year === MIN_BS_YEAR && shownBsMonth.month === 1;
  document.getElementById('bs-month-next').disabled = shownBsMonth.year === MAX_BS_YEAR && shownBsMonth.month === 12;

  const adYear = shownGregorianMonth.getFullYear();
  const adMonth = shownGregorianMonth.getMonth();
  const adLabel = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' }).format(shownGregorianMonth);
  gregorianMonthTitle.textContent = adLabel;
  const firstDay = new Date(adYear, adMonth, 1).getDay();
  const totalDays = new Date(adYear, adMonth + 1, 0).getDate();
  const adDays = [
    ...Array(firstDay).fill(null),
    ...Array.from({ length: totalDays }, (_, index) => index + 1),
  ];
  while (adDays.length < 42) adDays.push(null);
  renderCalendarGrid(
    gregorianCalendarGrid,
    adDays,
    adLabel,
    adYear === now.getFullYear() && adMonth === now.getMonth(),
    now.getDate(),
    (day) => new Intl.DateTimeFormat(undefined, { dateStyle: 'full' }).format(new Date(adYear, adMonth, day)),
  );
}

function shiftShownBsMonth(delta) {
  const lastIndex = (MAX_BS_YEAR - MIN_BS_YEAR + 1) * 12 - 1;
  const currentIndex = (shownBsMonth.year - MIN_BS_YEAR) * 12 + shownBsMonth.month - 1;
  const index = Math.max(0, Math.min(lastIndex, currentIndex + delta));
  shownBsMonth = { year: MIN_BS_YEAR + Math.floor(index / 12), month: index % 12 + 1 };
  renderCalendarWidgets(new Date());
}

document.getElementById('bs-month-prev').addEventListener('click', () => shiftShownBsMonth(-1));
document.getElementById('bs-month-next').addEventListener('click', () => shiftShownBsMonth(1));
document.getElementById('ad-month-prev').addEventListener('click', () => {
  shownGregorianMonth = new Date(shownGregorianMonth.getFullYear(), shownGregorianMonth.getMonth() - 1, 1);
  renderCalendarWidgets(new Date());
});
document.getElementById('ad-month-next').addEventListener('click', () => {
  shownGregorianMonth = new Date(shownGregorianMonth.getFullYear(), shownGregorianMonth.getMonth() + 1, 1);
  renderCalendarWidgets(new Date());
});

function updateNetworkStatus() {
  const online = navigator.onLine;
  networkStatus.classList.toggle('is-online', online);
  networkStatus.classList.toggle('is-offline', !online);
  networkStatus.setAttribute('aria-label', `Network ${online ? 'online' : 'offline'}`);
  networkLabel.textContent = online ? 'Online' : 'Offline';
  networkStatus.title = online
    ? 'The browser reports a network connection.'
    : 'The browser reports no network connection.';
}

function initializeBatteryStatus() {
  if (typeof navigator.getBattery !== 'function') return;
  void navigator.getBattery().then((battery) => {
    const update = () => {
      const percentage = Math.round(Math.max(0, Math.min(1, battery.level)) * 100);
      const charging = battery.charging;
      const label = `Battery ${percentage}%${charging ? ', charging' : ''}`;
      batteryLabel.textContent = `${percentage}%`;
      batteryLevel.setAttribute('width', String(12 * Math.max(0, battery.level)));
      batteryStatus.classList.toggle('is-charging', charging);
      batteryStatus.classList.toggle('is-low', percentage <= 20 && !charging);
      batteryStatus.setAttribute('aria-label', label);
      batteryStatus.title = label;
      batteryStatus.hidden = false;
    };
    update();
    battery.addEventListener('chargingchange', update);
    battery.addEventListener('levelchange', update);
  }).catch(() => {});
}

window.addEventListener('online', updateNetworkStatus);
window.addEventListener('offline', updateNetworkStatus);

function updateClock() {
  const now = new Date();
  const date = document.getElementById('status-date');
  const time = document.getElementById('status-time');
  date.dateTime = now.toISOString();
  time.dateTime = now.toISOString();
  date.textContent = new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short' }).format(now);
  const formattedTime = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit', hour12: true }).format(now);
  time.textContent = formattedTime;
  localClockTime.dateTime = now.toISOString();
  localClockDate.dateTime = now.toISOString();
  localClockTime.textContent = formattedTime;
  localClockDate.textContent = date.textContent;
  renderCalendarWidgets(now);
}

updateNetworkStatus();
initializeBatteryStatus();
updateClock();
const clockTimer=window.setInterval(updateClock, 1_000);
return ()=>{window.clearInterval(clockTimer);window.removeEventListener('online',updateNetworkStatus);window.removeEventListener('offline',updateNetworkStatus);};
}
