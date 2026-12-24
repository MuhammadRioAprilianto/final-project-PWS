// Menghitung rentang tanggal menurut zona waktu aplikasi (bukan zona waktu server).
function offsetMs(date, timeZone) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit',
    }).formatToParts(date).map((part) => [part.type, part.value])
  );
  const local = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second);
  return local - Math.floor(date.getTime() / 1000) * 1000;
}

function range(period, timeZone, now = new Date()) {
  if (!period) return {};
  const offset = offsetMs(now, timeZone);
  const local = new Date(now.getTime() + offset);
  const [year, month, day] = [local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()];
  const at = (y, m, d) => new Date(Date.UTC(y, m, d) - offset);

  if (period === 'today') return { from: at(year, month, day), to: at(year, month, day + 1) };
  if (period === 'tomorrow') return { from: at(year, month, day + 1), to: at(year, month, day + 2) };
  const sinceMonday = (local.getUTCDay() + 6) % 7;
  if (period === 'day_after') return { from: at(year, month, day + 2), to: at(year, month, day + 3) };
  if (period === 'next_week') return { from: at(year, month, day + 7 - sinceMonday), to: at(year, month, day + 14 - sinceMonday) };
  if (period === 'next_year') return { from: at(year + 1, 0, 1), to: at(year + 2, 0, 1) };
  if (period.startsWith('weekday_')) {
    const ahead = (Number(period.slice(8)) - 1 - sinceMonday + 7) % 7;
    return { from: at(year, month, day + ahead), to: at(year, month, day + ahead + 1) };
  }
  if (period === 'this_week') {
    const toMonday = 7 - sinceMonday;
    return { from: at(year, month, day), to: at(year, month, day + toMonday) };
  }
  if (period === 'this_month') return { from: at(year, month, 1), to: at(year, month + 1, 1) };
  if (period === 'next_month') return { from: at(year, month + 1, 1), to: at(year, month + 2, 1) };
  const target = Number(period.replace('month_', '')) - 1;
  const targetYear = target < month ? year + 1 : year;
  return { from: at(targetYear, target, 1), to: at(targetYear, target + 1, 1) };
}

module.exports = { range };
