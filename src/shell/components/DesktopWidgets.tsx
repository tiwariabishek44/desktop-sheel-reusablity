import type { ResolvedWorkspaceConfig } from '../config';
import { useState } from 'react';
import { MAX_BS_YEAR, MIN_BS_YEAR, NEPALI_MONTHS } from '../../vendor/nepali-date-utils/index.js';
import { calendarDays, currentBs, bsMonthData, shiftBsMonth } from '../calendar';
import type { Month } from '../calendar';
import { formatDate, formatTime } from '../hooks/useSystemStatus';

const weekdays = ['Su','Mo','Tu','We','Th','Fr','Sa'];
function CalendarGrid({id,className,label,days,today,dayLabel}:{id:string;className:string;label:string;days:(number|null)[];today:number|null;dayLabel:(day:number)=>string}) {
  return <div className={'calendar-widget-grid '+className} id={id} role="grid" aria-label={label}>
    {weekdays.map((day,index) => <span key={day} role="columnheader" aria-label={new Intl.DateTimeFormat(undefined,{weekday:'long'}).format(new Date(2024,0,7+index))}>{day}</span>)}
    {days.map((day,i) => <span key={i} role="gridcell" aria-selected={day!==null&&day===today}
      aria-label={day===null?undefined:dayLabel(day)} className={day!==null&&day===today?'is-today':undefined}>{day}</span>)}
  </div>;
}
function CalendarHeading({kind,label,prev,next,prevDisabled,nextDisabled}:{kind:'bs'|'ad';label:string;prev:()=>void;next:()=>void;prevDisabled?:boolean;nextDisabled?:boolean}) {
  const nepali=kind==='bs', name=nepali?'Nepali':'English';
  return <div className={'calendar-widget-heading'+(nepali?'':' gregorian-calendar-heading')}>
    <span><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/></svg><span id={nepali?'nepali-month-title':'gregorian-month-title'}>{label}</span></span>
    <div className="calendar-widget-controls">
      <button type="button" id={kind+'-month-prev'} aria-label={'Previous '+name+' month'} title={'Previous '+name+' month'} disabled={prevDisabled} onClick={prev}>‹</button>
      <button type="button" id={kind+'-month-next'} aria-label={'Next '+name+' month'} title={'Next '+name+' month'} disabled={nextDisabled} onClick={next}>›</button>
    </div>
  </div>;
}
export function DesktopWidgets({now,widgets}:{now:Date;widgets:ResolvedWorkspaceConfig['widgets']}) {
  const [bs, setBs] = useState<Month>(() => currentBs(now) ?? {year:now.getFullYear()<1913?MIN_BS_YEAR:MAX_BS_YEAR,month:1});
  const [ad, setAd] = useState(() => new Date(now.getFullYear(), now.getMonth(), 1));
  const todayBs = currentBs(now), bsData=bsMonthData(bs);
  const adLabel = new Intl.DateTimeFormat(undefined,{month:'long',year:'numeric'}).format(ad);
  const adYear=ad.getFullYear(), adMonth=ad.getMonth();
  const adDays=calendarDays(ad.getDay(),new Date(adYear,adMonth+1,0).getDate());
  const count=Object.values(widgets).filter(Boolean).length;
  if(count===0)return null;
  return <aside data-widget-count={count} className="desktop-widget-collection" aria-label="Calendar and time widgets">
    {widgets.nepaliCalendar&&<section className="desktop-widget nepali-calendar-widget" aria-label="Nepali calendar">
      <div className="widget-kicker">NEPALI CALENDAR</div>
      <CalendarHeading kind="bs" label={bsData.label} prev={()=>setBs(s=>shiftBsMonth(s,-1))} next={()=>setBs(s=>shiftBsMonth(s,1))} prevDisabled={bsData.min} nextDisabled={bsData.max}/>
      <CalendarGrid id="nepali-calendar-grid" className="nepali-calendar-grid" label={bsData.label} days={bsData.days}
        today={todayBs&&bs.year===todayBs.year&&bs.month===todayBs.month?todayBs.day:null}
        dayLabel={d=>d+' '+NEPALI_MONTHS[bs.month-1]+' '+bs.year}/>
    </section>}
    {widgets.clock&&<section className="desktop-widget time-widget" aria-label="Local time">
      <div className="widget-kicker">LOCAL TIME</div>
      <time className="clock-widget-time" id="local-clock-time" dateTime={now.toISOString()}>{formatTime(now)}</time>
      <time className="time-widget-date" id="local-clock-date" dateTime={now.toISOString()}>{formatDate(now)}</time>
    </section>}
    {widgets.gregorianCalendar&&<section className="desktop-widget gregorian-calendar-widget" aria-label="Gregorian calendar">
      <CalendarHeading kind="ad" label={adLabel}
        prev={()=>setAd(d=>new Date(d.getFullYear(),d.getMonth()-1,1))} next={()=>setAd(d=>new Date(d.getFullYear(),d.getMonth()+1,1))}/>
      <CalendarGrid id="gregorian-calendar-grid" className="gregorian-calendar-grid" label={adLabel} days={adDays}
        today={adYear===now.getFullYear()&&adMonth===now.getMonth()?now.getDate():null}
        dayLabel={d=>new Intl.DateTimeFormat(undefined,{dateStyle:'full'}).format(new Date(adYear,adMonth,d))}/>
    </section>}
  </aside>;
}
