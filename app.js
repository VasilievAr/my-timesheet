(() => {
    'use strict';
    const $ = id => document.getElementById(id), C = window.Core;
    let book = null, selectedBackup = null, toastTimer, errorShown = '', editorDate = '', dialogType = '';
    const names = { empty: 'Не заполнено', work: 'Работа', off: 'Выходной', paid: 'Оплачиваемое отсутствие', unpaid: 'Без оплаты' }, kinds = { salary: 'Зарплата', advance: 'Аванс', extra: 'Доплата' };
    const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const now = () => window.__TEST_NOW ? new Date(window.__TEST_NOW) : new Date(), today = () => C.iso(now()), clock = () => String(now().getHours()).padStart(2, '0') + ':' + String(now().getMinutes()).padStart(2, '0');
    const money = (c, cur = '₽') => (c / 100).toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).replace(/\u00a0/g, ' ') + ' ' + cur, hours = s => (s / 3600).toLocaleString('ru-RU', { maximumFractionDigits: 2 }), num = n => String(n).replace('.', ','), monthName = k => { let d = new Date(k + '-01T12:00:00'); let s = d.toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' }).replace(' г.', ''); return s[0].toUpperCase() + s.slice(1); }, dayName = d => new Date(d + 'T12:00:00').toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', weekday: 'long' });
    function toast(text) { $('toast').textContent = text; $('toast').classList.add('visible'); clearTimeout(toastTimer); toastTimer = setTimeout(() => $('toast').classList.remove('visible'), 3200); }
    function persist() { if (!book)
        return false; try {
        let payload = JSON.stringify(book), result;
        if (window.Android)
            result = JSON.parse(Android.save(payload));
        else {
            localStorage.setItem('my-timesheet-mobile', payload);
            result = { ok: true };
        }
        if (!result.ok)
            throw Error(result.error);
        if (window.Android && Android.updateWidgets) {
            try {
                Android.updateWidgets(JSON.stringify(C.widgetSnapshot(book)));
            }
            catch (_a) { }
        }
        if ($('save-status')) {
            $('save-status').textContent = 'Сохранено';
            $('save-status').classList.remove('save-error');
        }
        errorShown = '';
        return true;
    }
    catch (e) {
        if ($('save-status')) {
            $('save-status').textContent = 'Не удалось сохранить';
            $('save-status').classList.add('save-error');
        }
        if (errorShown !== e.message) {
            toast(e.message);
            errorShown = e.message;
        }
        return false;
    } }
    function ensureUi() { book.ui = book.ui || {}; book.ui.drafts = book.ui.drafts || {}; book.ui.settingsDrafts = book.ui.settingsDrafts || {}; book.ui.theme = book.ui.theme || 'system'; book.ui.month = book.ui.month || today().slice(0, 7); if (!C.validDate(book.ui.day) || book.ui.day.slice(0, 7) !== book.ui.month)
        book.ui.day = book.ui.month + '-01'; C.getMonth(book, book.ui.month); }
    function palette() { let theme = book ? book.ui.theme : 'system', dark = theme === 'dark' || theme === 'system' && (window.Android ? Android.systemDark() : matchMedia('(prefers-color-scheme:dark)').matches); document.body.classList.toggle('dark', dark); if (window.Android)
        Android.setDark(dark); }
    function changeView(view) { if (editorDate)
        commitEditor(false); book.ui.editingDay = ''; book.ui.screen = view; render(); persist(); window.scrollTo(0, 0); }
    function render() { ensureUi(); palette(); let view = book.ui.screen || 'today'; document.querySelectorAll('.view').forEach(el => el.hidden = el.id !== view + '-view'); document.querySelectorAll('[data-view]').forEach(el => { el.classList.toggle('active', el.dataset.view === view); el.setAttribute('aria-current', el.dataset.view === view ? 'page' : 'false'); }); renderHome(); if (view === 'calendar') {
        renderCalendar();
        renderEditor();
    }
    else {
        editorDate = '';
        $('editor-layer').classList.remove('open');
    } if (view === 'payments')
        renderPayments(); if (view === 'settings')
        renderSettings(); syncSheet(); }
    function summary(m) { let t = C.totals(m); return '<div class="metrics"><div class="card metric full"><span class="subtle">За записанные часы</span><strong class="value">' + money(t.earnedCents) + '</strong><small>' + hours(t.worked) + ' ч работы' + (t.open ? ' · смена ещё идёт' : '') + '</small></div><div class="card metric"><span class="subtle">Переработка</span><strong class="value">' + hours(t.extra) + ' ч</strong><small>+ ' + money(t.extraCents) + '</small></div><div class="card metric"><span class="subtle">Норма месяца</span><strong class="value">' + hours(t.norm) + ' ч</strong><small>ставка ' + money(t.hourlyCents) + '/ч</small></div></div>'; }
    function renderHome() { let date = today(), m = C.getMonth(book, date.slice(0, 7)), d = m.days[date], open = C.findOpen(book), t = C.totals(m), card = ''; if (open) {
        card = '<div class="card shift-card running"><span class="badge running">Смена идёт</span><h2>Пришёл в ' + esc(open.start) + '</h2><p class="subtle">' + esc(open.date === date ? 'Сегодня' : dayName(open.date)) + ' · обед ' + open.breakMinutes + ' мин</p><div class="shift-actions"><button class="primary" data-action="finish">Ушёл</button><button data-action="edit-open">Поправить время</button></div><p class="info-note">Приход уже сохранён. Часы и сумма будут учтены после ухода.</p></div>';
    }
    else if (d.status === 'work' && d.start && d.end) {
        card = '<div class="card shift-card"><span class="badge">Смена завершена</span><h2>' + hours(C.seconds(d)) + ' ч за сегодня</h2><p class="subtle num">' + esc(d.start) + ' — ' + esc(d.end) + ' · обед ' + d.breakMinutes + ' мин</p><div class="shift-actions"><button data-action="edit-today">Изменить день</button><button class="ghost" data-action="go-calendar">Открыть календарь</button></div></div>';
    }
    else {
        card = '<div class="card shift-card"><span class="badge">' + esc(d.status === 'empty' ? 'Новый рабочий день' : names[d.status]) + '</span><h2>Начать рабочий день</h2><p class="subtle">Отметь приход сейчас, а уход — вечером.</p><div class="shift-actions"><button class="primary" data-action="start">Пришёл</button><button data-action="manual-start">Указать время</button></div><p class="info-note">Кнопка поставит текущее время. Его можно исправить в карточке дня.</p></div>';
    } $('today-view').innerHTML = '<div class="welcome"><span class="eyebrow">Сегодня</span><h1>' + esc(new Date(date + 'T12:00:00').toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' })) + '</h1><p class="subtle">' + esc(new Date(date + 'T12:00:00').toLocaleDateString('ru-RU', { weekday: 'long' })) + ' · ' + esc(monthName(date.slice(0, 7))) + '</p></div><div class="home-grid">' + card + summary(m) + '</div><div class="card plan-line"><span><span class="subtle">План полного месяца</span><br><small>База + записанные переработки</small></span><strong>' + money(t.projectedCents) + '</strong></div><p class="info-note">У незавершённой смены часы пока не начислены. Праздники и сокращённые дни можно отметить через норму дня.</p>'; }
    function toolbar() { return '<div class="month-toolbar"><button class="arrow" data-action="prev-month" aria-label="Предыдущий месяц">‹</button><button class="month-button" data-action="pick-month">' + esc(monthName(book.ui.month)) + ' <span aria-hidden="true">⌄</span></button><button class="arrow" data-action="next-month" aria-label="Следующий месяц">›</button></div>'; }
    function renderCalendar() { let m = C.getMonth(book, book.ui.month), t = C.totals(m); $('calendar-toolbar').innerHTML = toolbar(); let first = new Date(book.ui.month + '-01T12:00:00').getDay(), offset = (first + 6) % 7, grid = '<div class="calendar-head">' + ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'].map(x => '<span>' + x + '</span>').join('') + '</div><div class="calendar-grid">' + '<div class="empty-cell" aria-hidden="true"></div>'.repeat(offset); Object.values(m.days).forEach(d => { let weekday = new Date(d.date + 'T12:00:00').getDay(), s = C.seconds(d), extra = Math.max(0, s - d.normSeconds), open = C.isOpen(d), caption = open ? '◷ идёт' : d.status === 'work' && d.end ? hours(s) + ' ч' + (extra ? ' +' + hours(extra) : '') : d.status === 'paid' ? 'Опл.' : d.status === 'unpaid' ? 'Без опл.' : d.status === 'off' ? 'Вых.' : '—'; grid += '<button class="day-tile' + (book.ui.day === d.date ? ' selected' : '') + (d.date === today() ? ' today' : '') + (open ? ' open' : '') + (d.note ? ' noted' : '') + '" data-day="' + d.date + '" aria-label="' + esc(dayName(d.date) + ', ' + names[d.status] + (open ? ', смена идёт' : ', ' + hours(s) + ' часов')) + '"><span class="n' + (weekday === 0 || weekday === 6 ? ' weekend' : '') + '">' + Number(d.date.slice(8)) + '</span><span class="hours">' + esc(caption) + '</span></button>'; }); grid += '</div><div class="calendar-meta">+ часы сверх нормы · точка — есть заметка<br>Ставка ' + money(t.hourlyCents) + '/ч. Праздники отмечаются вручную.</div>'; $('calendar-area').innerHTML = grid; $('calendar-summary').innerHTML = '<div class="calendar-metrics"><div><small>Отработано</small><span class="number">' + hours(t.worked) + ' ч</span><small>из ' + hours(t.norm) + ' ч</small></div><div><small>Переработка</small><span class="number">' + hours(t.extra) + ' ч</span><small>+ ' + money(t.extraCents) + '</small></div><div><small>Полный месяц</small><span class="number">' + money(t.projectedCents) + '</span><small>база + сверх</small></div></div>'; }
    function draftFor(date) { let d = C.getMonth(book, date.slice(0, 7)).days[date]; return book.ui.drafts[date] || { date, status: d.status, start: d.start, end: d.end, endDate: d.endDate, breakMinutes: String(d.breakMinutes), normHours: num(d.normSeconds / 3600), note: d.note }; }
    function renderEditor() { let date = book.ui.day, d = draftFor(date); editorDate = date; $('editor-layer').classList.toggle('open', !!book.ui.editingDay); $('day-editor').innerHTML = '<div class="editor-header"><div><span class="eyebrow">Выбранный день</span><h2>' + esc(new Date(date + 'T12:00:00').toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', weekday: 'short' })) + '</h2></div><button class="icon-close close-editor" data-action="close-editor" aria-label="Закрыть день">×</button></div><form id="day-form" class="form-stack" autocomplete="off"><label>Отметка<select name="status">' + Object.keys(names).map(k => '<option value="' + k + '"' + (d.status === k ? ' selected' : '') + '>' + esc(names[k]) + '</option>').join('') + '</select></label><div class="form-two"><label>Пришёл<input name="start" aria-label="Время прихода" data-time value="' + esc(d.start) + '" inputmode="numeric" maxlength="5" placeholder="08:30"></label><label>Ушёл<input name="end" aria-label="Время ухода" data-time value="' + esc(d.end) + '" inputmode="numeric" maxlength="5" placeholder="Вечером"></label></div><div class="form-two"><label>Обед, мин<input name="breakMinutes" value="' + esc(d.breakMinutes) + '" inputmode="numeric" aria-label="Обед в минутах"></label><label>Норма, ч<input name="normHours" value="' + esc(d.normHours) + '" inputmode="decimal" aria-label="Норма дня в часах"></label></div><details class="extra-details"' + (d.note || d.endDate && d.endDate !== date ? ' open' : '') + '><summary>Дата ухода и заметка</summary><div class="form-stack"><label>Дата ухода<input name="endDate" type="date" value="' + esc(d.endDate) + '" aria-label="Дата ухода"><small>Можно оставить пустой — определится по времени. Для ночной смены доступен следующий день.</small></label><label>Заметка<textarea name="note" maxlength="4000" placeholder="Необязательно">' + esc(d.note) + '</textarea></label></div></details><div id="day-result" class="editor-result"></div><div id="day-error" class="form-error" role="alert"></div><div class="editor-buttons"><button type="submit" class="primary">Записать день</button><button type="button" data-action="ordinary">Обычный день 08:30–17:30</button></div><p class="subtle">При выборе прихода отметка «Работа» появится автоматически. Уход можно указать вечером.</p></form>'; let form = $('day-form'); form.addEventListener('submit', e => { e.preventDefault(); if (commitEditor(true)) {
        book.ui.editingDay = '';
        $('editor-layer').classList.remove('open');
        syncSheet();
        persist();
        toast(C.isOpen(C.getMonth(book, date.slice(0, 7)).days[date]) ? 'Приход сохранён. Уход отметишь вечером.' : 'День сохранён');
    } }); form.addEventListener('input', e => { if (e.target.name === 'start' && e.target.value.trim())
        form.elements.status.value = 'work'; if (e.target.matches('[data-time]') && /^\d{4}$/.test(e.target.value))
        e.target.value = e.target.value.slice(0, 2) + ':' + e.target.value.slice(2); captureDraft(); previewEditor(); }); form.addEventListener('change', () => { captureDraft(); commitEditor(false); }); form.addEventListener('focusin', () => { book.ui.editingDay = date; persist(); }); form.addEventListener('focusout', e => { if (e.target.matches('[data-time]')) {
        try {
            e.target.value = C.time(e.target.value);
        }
        catch (_a) { }
    } captureDraft(); commitEditor(false); }); previewEditor(); }
    function captureEditor() { let f = $('day-form'); if (!f || !editorDate)
        return null; let r = { date: editorDate }; for (let key of ['status', 'start', 'end', 'breakMinutes', 'normHours', 'endDate', 'note'])
        r[key] = f.elements[key].value; return r; }
    function captureDraft() { let r = captureEditor(); if (!r)
        return; book.ui.drafts[editorDate] = r; persist(); }
    function previewEditor() { let raw = captureEditor(); if (!raw)
        return; try {
        let d = C.normalizeDay(raw), s = C.seconds(d), extra = Math.max(0, s - d.normSeconds);
        $('day-result').innerHTML = C.isOpen(d) ? '<span><small>Приход сохранится отдельно</small><br><strong>' + esc(d.start) + '</strong></span><span class="extra-text">Уход — вечером</span>' : '<strong>' + hours(s) + ' ч</strong><span class="extra-text">' + (extra ? '+' + hours(extra) + ' ч сверх' : d.status === 'paid' ? 'Оплачено ' + hours(d.normSeconds) + ' ч' : 'Без переработки') + '</span>';
        $('day-error').textContent = '';
    }
    catch (e) {
        $('day-result').innerHTML = '<span class="subtle">Проверьте введённые значения</span>';
        $('day-error').textContent = e.message;
    } }
    function commitEditor(showError) { let raw = captureEditor(); if (!raw)
        return true; try {
        let d = C.normalizeDay(raw);
        C.putDay(book, d);
        delete book.ui.drafts[editorDate];
        if (!persist())
            return false;
        previewEditor();
        renderCalendar();
        renderHome();
        return true;
    }
    catch (e) {
        book.ui.drafts[editorDate] = raw;
        persist();
        if ($('day-error'))
            $('day-error').textContent = e.message;
        if (showError)
            toast(e.message);
        return false;
    } }
    function openDay(date, raw) { if (editorDate)
        commitEditor(false); book.ui.month = date.slice(0, 7); book.ui.day = date; book.ui.screen = 'calendar'; book.ui.editingDay = date; C.getMonth(book, book.ui.month); if (raw)
        book.ui.drafts[date] = raw; render(); persist(); }
    function closeEditor() { if (editorDate)
        commitEditor(false); book.ui.editingDay = ''; $('editor-layer').classList.remove('open'); syncSheet(); persist(); }
    function startShift() { let open = C.findOpen(book); if (open) {
        openDay(open.date);
        return;
    } let date = today(), old = C.getMonth(book, date.slice(0, 7)).days[date]; if (old.status === 'work' && old.start && old.end) {
        openDay(date);
        return;
    } let d = Object.assign(Object.assign({}, old), { status: 'work', start: clock(), end: '', endDate: '' }); C.putDay(book, d); delete book.ui.drafts[date]; if (persist()) {
        renderHome();
        toast('Приход ' + d.start + ' сохранён');
    } }
    function finishShift() { let open = C.findOpen(book); if (!open)
        return; let raw = Object.assign(Object.assign({}, open), { breakMinutes: String(open.breakMinutes), normHours: num(open.normSeconds / 3600), end: clock(), endDate: today() }); try {
        let d = C.normalizeDay(raw);
        C.putDay(book, d);
        delete book.ui.drafts[d.date];
        if (persist()) {
            renderHome();
            toast('Уход ' + d.end + ' сохранён · ' + hours(C.seconds(d)) + ' ч');
        }
    }
    catch (e) {
        openDay(open.date, raw);
        toast(e.message);
    } }
    function changeMonth(delta, key) { if (editorDate)
        commitEditor(false); let target = key; if (!target) {
        let d = new Date(book.ui.month + '-01T12:00:00');
        d.setMonth(d.getMonth() + delta);
        target = C.iso(d).slice(0, 7);
    } try {
        C.getMonth(book, target);
    }
    catch (e) {
        toast(e.message);
        return;
    } book.ui.month = target; book.ui.day = target === today().slice(0, 7) ? today() : target + '-01'; book.ui.editingDay = ''; render(); persist(); }
    function showDialog(html, type) { dialogType = type; $('dialog-layer').innerHTML = '<section class="dialog" role="dialog" aria-modal="true">' + html + '</section>'; $('dialog-layer').hidden = false; syncSheet(); }
    function closeDialog() { dialogType = ''; selectedBackup = null; $('dialog-layer').hidden = true; $('dialog-layer').innerHTML = ''; syncSheet(); }
    function syncSheet() { document.body.classList.toggle('sheet-open', !$('dialog-layer').hidden || !!book && !!book.ui.editingDay && !matchMedia('(min-width:600px)').matches); }
    function monthDialog() { let [y, m] = book.ui.month.split('-').map(Number); showDialog('<div class="dialog-header"><h2>Выбрать месяц</h2><button class="icon-close" data-action="close-dialog" aria-label="Закрыть">×</button></div><div class="year-row"><button data-year="-1" aria-label="Предыдущий год">‹</button><input id="picker-year" inputmode="numeric" value="' + y + '" aria-label="Год"><button data-year="1" aria-label="Следующий год">›</button></div><div class="months-grid">' + Array.from({ length: 12 }, (_, i) => { let name = new Date(2026, i, 1).toLocaleDateString('ru-RU', { month: 'long' }); return '<button data-month="' + (i + 1) + '" class="' + (i + 1 === m ? 'selected' : '') + '">' + esc(name[0].toUpperCase() + name.slice(1)) + '</button>'; }).join('') + '</div>', 'month'); }
    function renderPayments() { let m = C.getMonth(book, book.ui.month), t = C.totals(m); let card = (label, plan, paid, cur) => '<div class="card currency-card"><span class="eyebrow">' + label + '</span><strong class="sum">' + (plan == null ? 'Укажите курс' : money(plan, cur)) + '</strong><div class="money-row"><span>Получено</span><strong>' + money(paid, cur) + '</strong></div><div class="money-row balance"><span>Остаток по плану</span><strong>' + (plan == null ? '—' : money(plan - paid, cur)) + '</strong></div></div>'; $('payments-view').innerHTML = '<div class="section-title"><h1>Выплаты</h1><span class="subtle">За рабочий месяц</span></div>' + toolbar() + '<div class="currency-cards">' + card('Рубли · план', t.rubPlan, t.rubPaid, '₽') + card('Лиры · план', t.tryPlan, t.tryPaid, '₺') + '</div>' + (t.tryPlan == null ? '<div class="notice">Курс вводится вручную в условиях месяца. Рубли делятся на курс рублей за 1 лиру. <button class="ghost small-link" data-action="go-settings">Указать курс</button></div>' : '') + (!t.splitKnown ? '<div class="notice warning">Переработка ' + money(t.extraCents) + ' пока не распределена по валютам. Выберите правило в условиях.</div>' : '') + '<button class="primary" data-action="add-payment">+ Получена выплата</button><div class="payment-list">' + (m.payments.length ? m.payments.slice().sort((a, b) => b.date.localeCompare(a.date)).map(p => '<button class="payment-item" data-payment="' + esc(p.id) + '"><span class="payment-text"><span>' + esc(kinds[p.kind]) + '</span><small>' + esc(p.date.split('-').reverse().join('.')) + (p.note ? ' · ' + esc(p.note) : '') + '</small></span><strong>' + money(p.amountCents, p.currency === 'RUB' ? '₽' : '₺') + '</strong></button>').join('') : '<div class="empty-state"><h3>Пока нет выплат</h3><span>Записывай фактически полученные переводы.<br>Аванс входит в лировую половину.</span></div>') + '</div><p class="info-note">План рассчитан для полного месяца. Не заполнено дней с нормой: ' + t.missing + '. Дата перевода может отличаться от рабочего месяца. Отрицательный остаток означает превышение плана.</p>'; }
    function paymentDialog(id) { let m = C.getMonth(book, book.ui.month), p = m.payments.find(p => p.id === id) || { id: '', date: today(), amountCents: 0, currency: 'RUB', kind: 'salary', note: '' }; showDialog('<div class="dialog-header"><div><h2>' + (!p.id ? 'Полученная выплата' : 'Изменить выплату') + '</h2><p class="subtle">В счёт ' + esc(monthName(book.ui.month)) + '</p></div><button class="icon-close" data-action="close-dialog" aria-label="Закрыть">×</button></div><form id="payment-form" class="form-stack"><input type="hidden" name="id" value="' + esc(p.id) + '"><div class="form-two"><label>Сумма<input name="amount" inputmode="decimal" value="' + (p.amountCents ? num((p.amountCents / 100).toFixed(2)) : '') + '" required></label><label>Валюта<select name="currency"><option value="RUB"' + (p.currency === 'RUB' ? ' selected' : '') + '>Рубли ₽</option><option value="TRY"' + (p.currency === 'TRY' ? ' selected' : '') + '>Лиры ₺</option></select></label></div><label>Дата получения<input name="date" type="date" value="' + p.date + '" required></label><label>Назначение<select name="kind">' + Object.keys(kinds).map(k => '<option value="' + k + '"' + (k === p.kind ? ' selected' : '') + '>' + esc(kinds[k]) + '</option>').join('') + '</select></label><label>Комментарий<textarea name="note" maxlength="2000">' + esc(p.note) + '</textarea></label><div id="payment-error" class="form-error" role="alert"></div><div class="buttons">' + (p.id ? '<button type="button" class="danger" data-delete-payment="' + esc(p.id) + '">Удалить</button>' : '') + '<button type="submit" class="primary">Записать</button></div></form>', 'payment'); $('payment-form').addEventListener('submit', e => { e.preventDefault(); let f = e.target; try {
        let amount = C.scaled(f.elements.amount.value, 2, 10000000);
        if (!amount)
            throw Error('Введите сумму больше нуля');
        if (!C.validDate(f.elements.date.value))
            throw Error('Проверьте дату');
        let p = { id: f.elements.id.value || Date.now().toString(36) + Math.random().toString(36).slice(2), date: f.elements.date.value, currency: f.elements.currency.value, amountCents: amount, kind: f.elements.kind.value, note: f.elements.note.value };
        let i = m.payments.findIndex(x => x.id === p.id);
        if (i < 0)
            m.payments.push(p);
        else
            m.payments[i] = p;
        if (persist()) {
            closeDialog();
            renderPayments();
            toast('Выплата сохранена');
        }
    }
    catch (err) {
        $('payment-error').textContent = err.message;
    } }); }
    function deletePayment(id) { showDialog('<div class="dialog-header"><h2>Удалить выплату?</h2><button class="icon-close" data-action="close-dialog" aria-label="Закрыть">×</button></div><p class="subtle">Запись исчезнет из журнала. Остаток к получению пересчитается.</p><div class="buttons"><button data-action="close-dialog">Отмена</button><button class="danger" data-confirm-delete="' + esc(id) + '">Удалить</button></div>', 'confirm-delete'); }
    function settingsRaw(m) { return book.ui.settingsDrafts[book.ui.month] || { salary: num((m.salaryCents / 100).toFixed(2)), rate: m.rateMicros ? num(m.rateMicros / 1000000) : '', hourly: m.hourlyMicros ? num(m.hourlyMicros / 1000000) : '', extraTo: m.extraTo, memo: m.memo }; }
    function renderSettings() { let m = C.getMonth(book, book.ui.month), r = settingsRaw(m), theme = book.ui.theme; $('settings-view').innerHTML = '<div class="section-title"><h1>Условия</h1><span class="subtle">Для выбранного месяца</span></div>' + toolbar() + '<div class="settings-columns"><form id="settings-form" class="card settings-card"><h2>Оплата труда</h2><label>База за полный месяц, ₽<input name="salary" inputmode="decimal" value="' + esc(r.salary) + '"></label><label>Рублей за 1 лиру<input name="rate" inputmode="decimal" value="' + esc(r.rate) + '" placeholder="Курс вручную"><span class="settings-help">Пусто или 0 — курс неизвестен. Сумма в лирах = рубли ÷ курс.</span></label><label>Часовая ставка вручную, ₽/ч<input name="hourly" inputmode="decimal" value="' + esc(r.hourly) + '" placeholder="Считать автоматически"><span class="settings-help">Пусто или 0 — база ÷ норма месяца.</span></label><label>Выплата переработок<select name="extraTo">' + [['unknown', 'Пока не уточнено'], ['rub', 'В рублях'], ['try', 'В лирах'], ['half', 'Пополам']].map(([k, v]) => '<option value="' + k + '"' + (r.extraTo === k ? ' selected' : '') + '>' + v + '</option>').join('') + '</select></label><label>Заметка об условиях<textarea name="memo" maxlength="4000">' + esc(r.memo) + '</textarea></label><div id="settings-error" class="form-error" role="alert"></div><button type="submit" class="primary">Сохранить условия</button></form><div class="form-stack"><div class="card settings-card"><h2>Оформление</h2><label>Тема<select id="theme-select">' + [['system', 'Как на телефоне'], ['light', 'Светлая'], ['dark', 'Тёмная']].map(([k, v]) => '<option value="' + k + '"' + (theme === k ? ' selected' : '') + '>' + v + '</option>').join('') + '</select></label></div><div class="card settings-card"><h2>Записи и резервные копии</h2><p class="settings-help">Табель хранится на этом телефоне. Резервную копию можно сохранить в выбранную папку и восстановить позже.</p><div class="backup-buttons"><button data-action="backup">Сохранить копию</button><button data-action="restore">Восстановить из копии</button><button data-action="csv">Выгрузить месяц в CSV</button></div></div><p class="settings-footer">База делится пополам: рубли и лиры. Аванс около 15 000 ₺ входит в лировую часть и учитывается после записи выплаты.<br><br>Переработка и выходные — обычная ставка ×1. Норма: будни ×8 часов, праздники меняются вручную.<br><br>Оплата неполного месяца и оплачиваемых отсутствий — оценка по часовой ставке; сверьте правила работодателя. Переход через полночь поддерживается, доплата за ночь отдельно не задана.<br><br>Мой табель · 1.2.0</p></div></div>'; let form = $('settings-form'); function capture() { let r = {}; for (let k of ['salary', 'rate', 'hourly', 'extraTo', 'memo'])
        r[k] = form.elements[k].value; book.ui.settingsDrafts[book.ui.month] = r; persist(); } form.addEventListener('input', capture); form.addEventListener('change', () => { capture(); saveSettings(false); }); form.addEventListener('focusout', () => { capture(); saveSettings(false); }); form.addEventListener('submit', e => { e.preventDefault(); if (saveSettings(true))
        toast('Условия сохранены'); }); $('theme-select').addEventListener('change', e => { book.ui.theme = e.target.value; palette(); persist(); }); }
    function saveSettings(show) { let f = $('settings-form'); if (!f)
        return true; try {
        let m = C.getMonth(book, book.ui.month), salary = C.scaled(f.elements.salary.value, 2, 10000000), rate = C.scaled(f.elements.rate.value || '0', 6, 10000), hourly = C.scaled(f.elements.hourly.value || '0', 6, 1000000);
        m.salaryCents = salary;
        m.rateMicros = rate;
        m.hourlyMicros = hourly;
        m.extraTo = f.elements.extraTo.value;
        m.memo = f.elements.memo.value;
        delete book.ui.settingsDrafts[book.ui.month];
        $('settings-error').textContent = '';
        renderHome();
        return persist();
    }
    catch (e) {
        $('settings-error').textContent = e.message;
        if (show)
            toast(e.message);
        return false;
    } }
    function backup() { if (editorDate)
        commitEditor(false); if (!persist())
        return; if (window.Android)
        Android.exportBackup();
    else
        download(JSON.stringify(book, null, 2), 'Мой табель ' + today() + '.json', 'application/json'); }
    function download(value, name, type) { let link = document.createElement('a'); link.href = URL.createObjectURL(new Blob([value], { type })); link.download = name; link.click(); setTimeout(() => URL.revokeObjectURL(link.href), 2000); }
    function receiveBackup(raw) { try {
        let clean = C.validateBook(JSON.parse(raw)), months = Object.keys(clean.months).length, days = Object.values(clean.months).reduce((n, m) => n + Object.values(m.days).filter(d => d.status !== 'empty').length, 0), payments = Object.values(clean.months).reduce((n, m) => n + m.payments.length, 0);
        showDialog('<div class="dialog-header"><h2>Восстановить табель?</h2><button class="icon-close" data-action="close-dialog" aria-label="Закрыть">×</button></div><p class="subtle">В копии месяцев: ' + months + ', заполненных дней: ' + days + ', выплат: ' + payments + '.</p><p class="notice warning" style="margin-top:16px">Текущий табель будет заменён этой копией. Сначала можно отменить и сохранить собственную резервную копию.</p><div class="buttons"><button data-action="close-dialog">Отмена</button><button class="primary" data-action="confirm-restore">Восстановить</button></div>', 'restore');
        selectedBackup = clean;
    }
    catch (e) {
        toast('Не удалось прочитать копию: ' + e.message);
    } }
    function csv() { let m = C.getMonth(book, book.ui.month), t = C.totals(m); const quote = s => '"' + String(s !== null && s !== void 0 ? s : '').replace(/^[=+@\-\t\r]/, "'$&").replace(/"/g, '""') + '"'; let rows = [['Дата', 'Отметка', 'Приход', 'Уход', 'Дата ухода', 'Обед, мин', 'Норма, ч', 'Работа, ч', 'Переработка, ч', 'Заметка']]; Object.values(m.days).forEach(d => rows.push([d.date, names[d.status], d.start, d.end, d.endDate, d.breakMinutes, hours(d.normSeconds), hours(C.seconds(d)), hours(Math.max(0, C.seconds(d) - d.normSeconds)), d.note])); rows.push([], ['План полного месяца, RUB', money(t.projectedCents, '')], ['За записанные часы, RUB', money(t.earnedCents, '')], [], ['Дата выплаты', 'Назначение', 'Валюта', 'Сумма', 'Комментарий']); m.payments.forEach(p => rows.push([p.date, kinds[p.kind], p.currency, (p.amountCents / 100).toFixed(2).replace('.', ','), p.note])); let value = '\ufeff' + rows.map(r => r.map(quote).join(';')).join('\r\n'); if (window.Android)
        Android.exportCsv(value, 'Табель ' + book.ui.month);
    else
        download(value, 'Табель ' + book.ui.month + '.csv', 'text/csv'); }
    function fatal(text) { $('app').innerHTML = '<main class="fatal"><h1>Не удалось открыть табель</h1><p class="subtle">' + esc(text) + '</p><button class="primary" data-action="restore">Восстановить резервную копию</button></main>'; }
    document.addEventListener('click', e => { let nav = e.target.closest('[data-view]'); if (nav && book) {
        changeView(nav.dataset.view);
        return;
    } let tile = e.target.closest('[data-day]'); if (tile) {
        openDay(tile.dataset.day);
        return;
    } let pay = e.target.closest('[data-payment]'); if (pay) {
        paymentDialog(pay.dataset.payment);
        return;
    } let del = e.target.closest('[data-delete-payment]'); if (del) {
        deletePayment(del.dataset.deletePayment);
        return;
    } let confirm = e.target.closest('[data-confirm-delete]'); if (confirm) {
        let m = C.getMonth(book, book.ui.month);
        m.payments = m.payments.filter(p => p.id !== confirm.dataset.confirmDelete);
        if (persist()) {
            closeDialog();
            renderPayments();
        }
        return;
    } let year = e.target.closest('[data-year]'); if (year) {
        let n = Number($('picker-year').value) + Number(year.dataset.year);
        $('picker-year').value = Math.max(1900, Math.min(2200, n));
        return;
    } let month = e.target.closest('[data-month]'); if (month) {
        let y = $('picker-year').value;
        if (!/^\d{4}$/.test(y) || +y < 1900 || +y > 2200) {
            toast('Год: от 1900 до 2200');
            return;
        }
        let key = y + '-' + month.dataset.month.padStart(2, '0');
        closeDialog();
        changeMonth(0, key);
        return;
    } let b = e.target.closest('[data-action]'); if (!b)
        return; let action = b.dataset.action; if (action === 'restore') {
        if (window.Android)
            Android.importBackup();
        else {
            let input = document.createElement('input');
            input.type = 'file';
            input.accept = '.json,application/json';
            input.onchange = () => { if (input.files[0]) {
                let reader = new FileReader();
                reader.onload = () => receiveBackup(reader.result);
                reader.readAsText(input.files[0]);
            } };
            input.click();
        }
        return;
    } if (action === 'close-dialog') {
        closeDialog();
        return;
    } if (action === 'confirm-restore' && selectedBackup) {
        let before = book;
        book = selectedBackup;
        ensureUi();
        if (persist()) {
            closeDialog();
            $('app').innerHTML = originalApp;
            render();
            persist();
            toast('Табель восстановлен');
        }
        else
            book = before;
        return;
    } if (!book)
        return; try {
        switch (action) {
            case 'start':
                startShift();
                break;
            case 'finish':
                finishShift();
                break;
            case 'edit-open': {
                let d = C.findOpen(book);
                if (d)
                    openDay(d.date);
                break;
            }
            case 'edit-today':
                openDay(today());
                break;
            case 'manual-start': {
                let d = C.getMonth(book, today().slice(0, 7)).days[today()];
                openDay(today(), Object.assign(Object.assign({}, draftFor(d.date)), { status: 'work' }));
                break;
            }
            case 'go-calendar':
                changeView('calendar');
                break;
            case 'go-settings':
                changeView('settings');
                break;
            case 'close-editor':
                closeEditor();
                break;
            case 'ordinary': {
                let f = $('day-form');
                f.elements.status.value = 'work';
                f.elements.start.value = '08:30';
                f.elements.end.value = '17:30';
                f.elements.endDate.value = editorDate;
                f.elements.breakMinutes.value = '60';
                captureDraft();
                commitEditor(true);
                break;
            }
            case 'prev-month':
                changeMonth(-1);
                break;
            case 'next-month':
                changeMonth(1);
                break;
            case 'pick-month':
                monthDialog();
                break;
            case 'add-payment':
                paymentDialog();
                break;
            case 'backup':
                backup();
                break;
            case 'csv':
                csv();
                break;
        }
    }
    catch (err) {
        toast(err.message);
    } });
    $('dialog-layer').addEventListener('click', e => { if (e.target === $('dialog-layer'))
        closeDialog(); });
    document.addEventListener('focusin', e => { document.body.classList.toggle('keyboard', e.target.matches('textarea')); });
    document.addEventListener('focusout', () => setTimeout(() => { var _a; return document.body.classList.toggle('keyboard', (_a = document.activeElement) === null || _a === void 0 ? void 0 : _a.matches('textarea')); }, 0));
    document.addEventListener('visibilitychange', () => { if (book)
        persist(); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && window.App.back())
        e.preventDefault(); });
    const originalApp = $('app').innerHTML;
    function fromWidget(request) { if (!book || !request)
        return false; if (window.ValuePicker)
        ValuePicker.back(); if (editorDate)
        closeEditor(); let action = request.action; if (action === 'calendar') {
        book.ui.month = today().slice(0, 7);
        book.ui.day = today();
        changeView('calendar');
        return true;
    } changeView('today'); if (action === 'start') {
        if (request.date && request.date !== today()) {
            toast('Наступил другой день. Проверьте время и отметьте приход.');
            return false;
        }
        startShift();
    }
    else if (action === 'finish') {
        let open = C.findOpen(book);
        if (!open || open.date !== request.date || open.start !== request.start) {
            toast('Смена уже изменилась. Проверьте время в табеле.');
            return false;
        }
        finishShift();
    } return true; }
    window.App = { persist, receiveBackup, fromWidget, nativeNotice: toast, back() { if (window.ValuePicker && ValuePicker.back())
            return true; if (!$('dialog-layer').hidden) {
            closeDialog();
            return true;
        } if (book && book.ui.editingDay && !matchMedia('(min-width:600px)').matches) {
            closeEditor();
            return true;
        } if (book && book.ui.screen !== 'today') {
            changeView('today');
            return true;
        } persist(); return false; }, viewportChanged() { if (book) {
            palette();
            syncSheet();
        } }, onResume() { if (book) {
            palette();
            renderHome();
            syncSheet();
            persist();
        } }, getBook() { return JSON.parse(JSON.stringify(book)); } };
    try {
        let loaded = window.Android ? JSON.parse(Android.load()) : { ok: true, data: JSON.parse(localStorage.getItem('my-timesheet-mobile') || 'null') };
        if (!loaded.ok)
            throw Error(loaded.error);
        book = loaded.data ? C.validateBook(loaded.data) : C.newBook(now());
        ensureUi();
        render();
        persist();
        if (loaded.recovered)
            toast('Открыта предыдущая сохранённая версия. Сделайте резервную копию.');
    }
    catch (e) {
        fatal(e.message);
    }
})();
