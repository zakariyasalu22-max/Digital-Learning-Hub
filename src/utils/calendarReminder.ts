export async function requestStudyNotificationPermission(): Promise<'granted' | 'denied' | 'unsupported'> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  if (Notification.permission === 'granted') {
    return 'granted';
  }
  if (Notification.permission === 'denied') {
    return 'denied';
  }
  const result = await Notification.requestPermission();
  return result === 'granted' ? 'granted' : 'denied';
}

export function showStudyNotification(title: string, body: string) {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;
  try {
    new Notification(title, {
      body,
      icon: '/icon.svg',
    });
  } catch {
    // Some mobile browsers require ServiceWorkerRegistration.showNotification
  }
}

export function downloadStudyReminderIcs(timeHHMM: string, title: string, description: string) {
  const [hhRaw, mmRaw] = (timeHHMM || '19:00').split(':');
  const hh = String(Math.min(23, Math.max(0, Number(hhRaw) || 19))).padStart(2, '0');
  const mm = String(Math.min(59, Math.max(0, Number(mmRaw) || 0))).padStart(2, '0');

  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const dtStart = `${y}${m}${d}T${hh}${mm}00`;

  const endDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), Number(hh), Number(mm) + 10);
  const eHh = String(endDate.getHours()).padStart(2, '0');
  const eMm = String(endDate.getMinutes()).padStart(2, '0');
  const dtEnd = `${y}${m}${d}T${eHh}${eMm}00`;

  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Digital Learning Hub//Study Reminder//EN',
    'BEGIN:VEVENT',
    `UID:dlh-daily-study-${Date.now()}@digitallearninghub`,
    `DTSTAMP:${y}${m}${d}T000000Z`,
    `DTSTART:${dtStart}`,
    `DTEND:${dtEnd}`,
    'RRULE:FREQ=DAILY',
    `SUMMARY:${title.replace(/[\r\n]/g, ' ')}`,
    `DESCRIPTION:${description.replace(/[\r\n]/g, ' ')}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');

  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'digital-learning-hub-study-reminder.ics';
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
