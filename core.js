(function (root, factory) { var api = factory(); if (typeof module === 'object' && module.exports)
    module.exports = api;
else
    root.Core = api; })(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';
    const STATUS = ['empty', 'work', 'off', 'paid', 'unpaid'];
    function fail(msg) { throw new Error(msg); }
    function scaled(raw, places, max) { let s = String(raw == null ? '' : raw).trim().replace(',', '.'); if (!/^\d+(\.\d*)?$/.test(s))
        fail('Введите число без знаков и пробелов'); let a = s.split('.'); if ((a[1] || '').length > places)
        fail('Слишком много знаков после запятой'); let n = Number(a[0]) * Math.pow(10, places) + Number((a[1] || '').padEnd(places, '0') || 0); if (!Number.isSafeInteger(n) || n < 0 || n > max * Math.pow(10, places))
        fail('Значение вне допустимого диапазона'); return n; }
    function mulDiv(a, b, d) { if (d <= 0)
        fail('Укажите норму месяца или часовую ставку'); let n; if (typeof BigInt === 'function') {
        let den = BigInt(d);
        n = Number((BigInt(a) * BigInt(b) + den / BigInt(2)) / den);
    }
    else
        n = Math.round(a * b / d); if (!Number.isSafeInteger(n))
        fail('Сумма слишком велика'); return n; }
    function time(value) { let s = String(value || '').trim().replace('.', ':'); if (!s)
        return ''; if (/^\d{1,4}$/.test(s))
        s = s.length <= 2 ? s + ':00' : s.slice(0, -2) + ':' + s.slice(-2); let m = s.match(/^(\d{1,2}):(\d{1,2})$/); if (!m || +m[1] > 23 || +m[2] > 59)
        fail('Время: 08:30, 0830 или 830'); return m[1].padStart(2, '0') + ':' + m[2].padStart(2, '0'); }
    function iso(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
    function validDate(s) { if (!/^\d{4}-\d{2}-\d{2}$/.test(s))
        return false; let d = new Date(s + 'T12:00:00'); return !isNaN(d) && iso(d) === s; }
    function nextDate(s, n) { let d = new Date(s + 'T12:00:00'); d.setDate(d.getDate() + n); return iso(d); }
    function dateDiff(a, b) { let x = a.split('-').map(Number), y = b.split('-').map(Number); return (Date.UTC(y[0], y[1] - 1, y[2]) - Date.UTC(x[0], x[1] - 1, x[2])) / 86400000; }
    function minute(t) { return Number(t.slice(0, 2)) * 60 + Number(t.slice(3)); }
    function dayDefault(date) { let weekday = new Date(date + 'T12:00:00').getDay(); return { date, status: 'empty', start: '', end: '', endDate: '', breakMinutes: 60, normSeconds: weekday === 0 || weekday === 6 ? 0 : 28800, note: '' }; }
    function createMonth(key, prev) { if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(key))
        fail('Неверный месяц'); let [y, m] = key.split('-').map(Number); if (y < 1900 || y > 2200)
        fail('Год должен быть от 1900 до 2200'); let count = new Date(y, m, 0).getDate(), days = {}; for (let n = 1; n <= count; n++) {
        let date = key + '-' + String(n).padStart(2, '0');
        days[date] = dayDefault(date);
    } return { salaryCents: prev ? prev.salaryCents : 20500000, rateMicros: 0, hourlyMicros: prev ? prev.hourlyMicros : 0, extraTo: prev ? prev.extraTo : 'unknown', memo: '', days, payments: [] }; }
    function newBook(now) { let key = iso(now || new Date()).slice(0, 7); return { mobileTimesheet: 1, months: { [key]: createMonth(key) }, ui: { month: key, day: iso(now || new Date()), screen: 'today', theme: 'system', drafts: {} } }; }
    function getMonth(book, key) { if (!book.months[key]) {
        let prevKey = Object.keys(book.months).filter(k => k < key).sort().pop();
        book.months[key] = createMonth(key, book.months[prevKey]);
    } return book.months[key]; }
    function normalizeDay(raw) { if (!validDate(raw.date))
        fail('Неверная дата'); if (!STATUS.includes(raw.status))
        fail('Выберите отметку дня'); let d = { date: raw.date, status: raw.status, start: time(raw.start), end: time(raw.end), endDate: raw.endDate || '', breakMinutes: scaled(raw.breakMinutes, 0, 1439), normSeconds: scaled(raw.normHours, 2, 24) * 36, note: String(raw.note || '').slice(0, 4000) }; if (d.end && !d.start)
        fail('Сначала укажите время прихода'); if (d.endDate && !validDate(d.endDate))
        fail('Проверьте дату ухода'); if (d.start && d.end && !d.endDate)
        d.endDate = nextDate(d.date, minute(d.end) < minute(d.start) ? 1 : 0); seconds(d); return d; }
    function isOpen(d) { return d.status === 'work' && !!d.start && !d.end; }
    function seconds(d) { if (d.status !== 'work' || !d.start || !d.end)
        return 0; let endDate = d.endDate || nextDate(d.date, minute(d.end) < minute(d.start) ? 1 : 0), diff = dateDiff(d.date, endDate), mins = diff * 1440 + minute(d.end) - minute(d.start); if (mins <= 0 || mins > 1440)
        fail('Укажите уход в пределах 24 часов от прихода'); if (d.breakMinutes >= mins)
        fail('Обед должен быть короче смены'); return (mins - d.breakMinutes) * 60; }
    function findOpen(book) { let list = []; Object.values(book.months).forEach(m => Object.values(m.days).forEach(d => { if (isOpen(d))
        list.push(d); })); return list.sort((a, b) => a.date.localeCompare(b.date))[0] || null; }
    function putDay(book, d) { let old = findOpen(book); if (isOpen(d) && old && old.date !== d.date)
        fail('Сначала завершите смену за ' + old.date.split('-').reverse().join('.')); getMonth(book, d.date.slice(0, 7)).days[d.date] = d; }
    function totals(m) { let t = { norm: 0, worked: 0, regular: 0, extra: 0, paid: 0, open: 0, missing: 0, rubPaid: 0, tryPaid: 0 }; Object.values(m.days).forEach(d => { t.norm += d.normSeconds; let s = seconds(d); t.worked += s; t.regular += Math.min(d.normSeconds, s); t.extra += Math.max(0, s - d.normSeconds); if (d.status === 'paid')
        t.paid += d.normSeconds; if (isOpen(d))
        t.open++; if (d.normSeconds > 0 && (d.status === 'empty' || isOpen(d) || (d.status === 'work' && !d.start)))
        t.missing++; }); let amount = s => m.hourlyMicros ? mulDiv(m.hourlyMicros, s, 36000000) : t.norm ? mulDiv(m.salaryCents, s, t.norm) : 0; t.hourlyCents = m.hourlyMicros ? mulDiv(m.hourlyMicros, 1, 10000) : t.norm ? mulDiv(m.salaryCents, 3600, t.norm) : 0; t.extraCents = amount(t.extra); t.earnedCents = amount(t.regular + t.extra + t.paid); t.projectedCents = m.salaryCents + t.extraCents; let rub = mulDiv(m.salaryCents, 1, 2), liraRub = m.salaryCents - rub; t.splitKnown = t.extra === 0 || m.extraTo !== 'unknown'; if (m.extraTo === 'rub')
        rub += t.extraCents; if (m.extraTo === 'try')
        liraRub += t.extraCents; if (m.extraTo === 'half') {
        let a = mulDiv(t.extraCents, 1, 2);
        rub += a;
        liraRub += t.extraCents - a;
    } m.payments.forEach(p => { if (p.currency === 'RUB')
        t.rubPaid += p.amountCents;
    else
        t.tryPaid += p.amountCents; }); t.rubPlan = rub; t.tryPlan = m.rateMicros ? mulDiv(liraRub, 1000000, m.rateMicros) : null; return t; }
    function validateBook(input) { if (!input || input.mobileTimesheet !== 1 || !input.months || typeof input.months !== 'object' || Array.isArray(input.months))
        fail('Это не резервная копия мобильного табеля'); let keys = Object.keys(input.months); if (keys.length > 1200)
        fail('Слишком много месяцев'); let result = { mobileTimesheet: 1, months: {}, ui: { month: '', day: '', screen: 'today', theme: 'system', drafts: {} } }, opened = 0; keys.forEach(key => { let base = createMonth(key), raw = input.months[key]; if (!raw || !raw.days || !Array.isArray(raw.payments))
        fail('Повреждена структура месяца'); for (let name of ['salaryCents', 'rateMicros', 'hourlyMicros']) {
        let n = raw[name];
        if (!Number.isSafeInteger(n) || n < 0 || n > (name === 'salaryCents' ? 1000000000 : 1000000000000))
            fail('Некорректные условия оплаты');
        base[name] = n;
    } if (!['unknown', 'rub', 'try', 'half'].includes(raw.extraTo))
        fail('Неверная валюта переработки'); base.extraTo = raw.extraTo; base.memo = String(raw.memo || '').slice(0, 4000); Object.keys(raw.days).forEach(date => { if (!base.days[date])
        fail('Дата не относится к месяцу'); let d = raw.days[date]; if (!d || !Number.isInteger(d.normSeconds) || d.normSeconds < 0 || d.normSeconds > 86400 || d.normSeconds % 36 !== 0 || !Number.isInteger(d.breakMinutes) || d.breakMinutes < 0 || d.breakMinutes > 1439)
        fail('Некорректная норма или обед'); let clean = normalizeDay({ date, status: d.status, start: d.start, end: d.end, endDate: d.endDate, breakMinutes: d.breakMinutes, normHours: (d.normSeconds / 3600).toFixed(2), note: d.note }); base.days[date] = clean; if (isOpen(clean))
        opened++; }); if (raw.payments.length > 10000)
        fail('Слишком много выплат'); base.payments = raw.payments.map(p => { if (!validDate(p.date) || !['RUB', 'TRY'].includes(p.currency) || !Number.isSafeInteger(p.amountCents) || p.amountCents <= 0 || p.amountCents > 1000000000 || !['salary', 'advance', 'extra'].includes(p.kind))
        fail('Некорректная выплата'); return { id: String(p.id || '').slice(0, 100), date: p.date, currency: p.currency, amountCents: p.amountCents, kind: p.kind, note: String(p.note || '').slice(0, 2000) }; }); totals(base); result.months[key] = base; }); if (opened > 1)
        fail('В копии несколько незавершённых смен'); let ui = input.ui || {}; result.ui.month = keys.includes(ui.month) ? ui.month : keys.sort().pop() || iso(new Date()).slice(0, 7); result.ui.day = validDate(ui.day) ? ui.day : result.ui.month + '-01'; result.ui.screen = ['today', 'calendar', 'payments', 'settings'].includes(ui.screen) ? ui.screen : 'today'; result.ui.theme = ['system', 'light', 'dark'].includes(ui.theme) ? ui.theme : 'system'; result.ui.editingDay = validDate(ui.editingDay) ? ui.editingDay : ''; result.ui.settingsDrafts = ui.settingsDrafts && typeof ui.settingsDrafts === 'object' ? ui.settingsDrafts : {}; if (ui.drafts && typeof ui.drafts === 'object')
        Object.keys(ui.drafts).slice(0, 400).forEach(k => { if (validDate(k) && typeof ui.drafts[k] === 'object')
            result.ui.drafts[k] = ui.drafts[k]; }); return result; }
    function widgetSnapshot(book) { let months = {}; Object.keys(book.months).forEach(key => { let m = book.months[key], t = totals(m), days = {}; Object.values(m.days).forEach(d => { days[d.date] = { status: d.status, start: d.start, end: d.end, seconds: seconds(d) }; }); months[key] = { worked: t.worked, extra: t.extra, norm: t.norm, projectedCents: t.projectedCents, extraCents: t.extraCents, days }; }); let open = findOpen(book); return { widgetVersion: 1, months, open: open ? { date: open.date, start: open.start } : null }; }
    return { scaled, mulDiv, time, iso, validDate, nextDate, dateDiff, dayDefault, createMonth, newBook, getMonth, normalizeDay, seconds, isOpen, findOpen, putDay, totals, validateBook, widgetSnapshot };
});
