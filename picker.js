(() => {
    'use strict';
    // Local touch controls. Only note/comment textareas use the system keyboard.
    const C = window.Core, esc = s => String(s !== null && s !== void 0 ? s : '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const configs = {
        breakMinutes: { title: 'Обед', unit: 'мин', places: 0, max: 1439, presets: ['0', '30', '45', '60', '90'] },
        normHours: { title: 'Норма дня', unit: 'ч', places: 2, max: 24, presets: ['0', '4', '7', '7,5', '8', '12'] },
        salary: { title: 'База за месяц', unit: '₽', places: 2, max: 10000000 },
        rate: { title: 'Рублей за 1 лиру', unit: '₽ / ₺', places: 6, max: 10000 },
        hourly: { title: 'Часовая ставка', unit: '₽ / ч', places: 6, max: 1000000 },
        amount: { title: 'Полученная сумма', places: 2, max: 10000000 },
        'picker-year': { title: 'Год', places: 0, min: 1900, max: 2200 }
    };
    let current = null, layer = null;
    const pad = n => String(n).padStart(2, '0');
    function decorate(root = document) {
        root.querySelectorAll('input:not([type="hidden"])').forEach(input => {
            if (input.type === 'file')
                return;
            if (input.type === 'date') {
                input.dataset.date = '';
                input.type = 'text';
            }
            input.readOnly = true;
            input.inputMode = 'none';
            input.setAttribute('aria-haspopup', 'dialog');
            input.classList.add('touch-value');
        });
    }
    function heading(title, hint = '') { return '<div class="dialog-header"><div><h2 id="value-picker-title">' + esc(title) + '</h2>' + (hint ? '<p class="subtle picker-hint">' + esc(hint) + '</p>' : '') + '</div><button type="button" class="icon-close" data-picker-close aria-label="Отмена">×</button></div>'; }
    function footer(clear = true) { return '<div class="picker-footer">' + (clear ? '<button type="button" class="ghost" data-picker-clear>Очистить</button>' : '<button type="button" class="ghost" data-picker-close>Отмена</button>') + '<button type="button" class="primary" data-picker-apply>Готово</button></div>'; }
    function host(html) {
        if (!layer) {
            layer = document.createElement('div');
            layer.id = 'value-picker-layer';
            layer.className = 'dialog-layer value-picker-layer';
            document.body.appendChild(layer);
            layer.addEventListener('click', e => { if (e.target === layer || e.target.closest('[data-picker-close]'))
                close();
            else if (e.target.closest('[data-picker-apply]'))
                apply();
            else if (e.target.closest('[data-picker-clear]'))
                setValue(''); });
        }
        layer.innerHTML = '<section class="dialog value-picker" role="dialog" aria-modal="true" aria-labelledby="value-picker-title">' + html + '</section>';
        layer.hidden = false;
        document.body.classList.add('picker-open');
        document.getElementById('app').inert = true;
        document.getElementById('dialog-layer').inert = true;
        layer.querySelector('[data-picker-close]').focus({ preventScroll: true });
    }
    function close() { if (!current)
        return false; let input = current.input; current = null; layer.hidden = true; layer.innerHTML = ''; document.body.classList.remove('picker-open'); document.getElementById('app').inert = false; document.getElementById('dialog-layer').inert = false; if (input.isConnected)
        input.focus({ preventScroll: true }); return true; }
    function setValue(value) { if (!current)
        return; let input = current.input; close(); if (!input.isConnected)
        return; input.value = value; input.dispatchEvent(new Event('input', { bubbles: true })); input.dispatchEvent(new Event('change', { bubbles: true })); }
    function open(input) {
        if (current || !input.isConnected)
            return;
        input.blur();
        if (input.hasAttribute('data-time'))
            openTime(input);
        else if (input.hasAttribute('data-date'))
            openDate(input);
        else
            openNumber(input);
    }
    function wheelMarkup(name, count) { return '<div class="wheel-column"><span class="wheel-label">' + name + '</span><div class="wheel-frame"><div class="wheel-band" aria-hidden="true"></div><div class="time-wheel" role="spinbutton" tabindex="0" aria-label="' + name + '" aria-valuemin="0" aria-valuemax="' + (count - 1) + '">' + Array.from({ length: count }, (_, i) => '<button type="button" tabindex="-1" class="wheel-item" data-wheel-index="' + i + '">' + pad(i) + '</button>').join('') + '</div></div></div>'; }
    function readWheels() { if (!current || current.kind !== 'time')
        return; current.wheels.forEach((wheel, i) => { let n = Math.max(0, Math.min(i ? 59 : 23, Math.round(wheel.scrollTop / 44))); current.parts[i] = n; wheel.setAttribute('aria-valuenow', n); wheel.setAttribute('aria-valuetext', pad(n)); wheel.querySelectorAll('.wheel-item').forEach((item, j) => item.classList.toggle('chosen', j === n)); }); layer.querySelector('.time-preview').textContent = current.parts.map(pad).join(':'); }
    function moveWheels(parts) { current.parts = parts; current.wheels.forEach((wheel, i) => { wheel.scrollTop = parts[i] * 44; }); readWheels(); }
    function openTime(input) {
        let initial;
        try {
            initial = C.time(input.value);
        }
        catch (_a) { }
        let fallback = input.name === 'end' ? '17:30' : '08:30';
        current = { kind: 'time', input, parts: (initial || fallback).split(':').map(Number), wheels: [] };
        host(heading(input.name === 'end' ? 'Время ухода' : 'Время прихода', 'Прокрути часы и минуты') + '<div class="time-preview" aria-live="off"></div><div class="time-wheels">' + wheelMarkup('Часы', 24) + '<span class="wheel-colon" aria-hidden="true">:</span>' + wheelMarkup('Минуты', 60) + '</div><div class="picker-presets"><button type="button" data-time-now>Сейчас</button><button type="button" data-time-regular>' + fallback + '</button></div>' + footer());
        current.wheels = [...layer.querySelectorAll('.time-wheel')];
        current.wheels.forEach((wheel, i) => {
            wheel.addEventListener('scroll', readWheels, { passive: true });
            wheel.addEventListener('click', e => { let item = e.target.closest('[data-wheel-index]'); if (item) {
                wheel.scrollTop = Number(item.dataset.wheelIndex) * 44;
                readWheels();
            } });
            wheel.addEventListener('keydown', e => { if (!['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key))
                return; e.preventDefault(); let max = i ? 59 : 23, n = e.key === 'Home' ? 0 : e.key === 'End' ? max : current.parts[i] + (e.key === 'ArrowDown' ? 1 : -1); wheel.scrollTop = Math.max(0, Math.min(max, n)) * 44; readWheels(); });
        });
        layer.querySelector('[data-time-now]').onclick = () => { let n = window.__TEST_NOW ? new Date(window.__TEST_NOW) : new Date(); moveWheels([n.getHours(), n.getMinutes()]); };
        layer.querySelector('[data-time-regular]').onclick = () => moveWheels(fallback.split(':').map(Number));
        moveWheels(current.parts);
    }
    function openNumber(input) {
        let config = configs[input.name] || configs[input.id] || { title: 'Значение', places: 2, max: 10000000 };
        current = { kind: 'number', input, config, value: input.value.replace('.', ','), fresh: true };
        let presets = (config.presets || []).map(v => '<button type="button" data-number-preset="' + v + '">' + v + (config.unit ? ' ' + esc(config.unit) : '') + '</button>').join('');
        host(heading(config.title, config.unit || '') + '<output class="number-preview" aria-live="polite"></output><div class="form-error picker-error" role="alert"></div>' + (presets ? '<div class="picker-presets">' + presets + '</div>' : '') + '<div class="number-pad">' + ['1', '2', '3', '4', '5', '6', '7', '8', '9', config.places ? ',' : '', '0', '⌫'].map(k => '<button type="button" data-number-key="' + k + '"' + (!k ? ' disabled aria-hidden="true"' : k === '⌫' ? ' aria-label="Стереть цифру"' : '') + '>' + k + '</button>').join('') + '</div>' + footer(input.id !== 'picker-year'));
        updateNumber();
        layer.querySelectorAll('[data-number-key]').forEach(b => b.onclick = () => {
            const k = b.dataset.numberKey, s = current;
            if (k === '⌫') {
                s.value = s.value.slice(0, -1);
                s.fresh = false;
            }
            else if (k === ',') {
                if (s.fresh) {
                    s.value = '0,';
                    s.fresh = false;
                }
                else if (!s.value.includes(','))
                    s.value = (s.value || '0') + ',';
            }
            else {
                if (s.fresh) {
                    s.value = '';
                    s.fresh = false;
                }
                if (s.value.length < 18) {
                    let fraction = s.value.split(',')[1];
                    if (fraction === undefined || fraction.length < s.config.places)
                        s.value = s.value === '0' ? k : s.value + k;
                }
            }
            updateNumber();
        });
        layer.querySelectorAll('[data-number-preset]').forEach(b => b.onclick = () => { current.value = b.dataset.numberPreset; current.fresh = true; updateNumber(); });
    }
    function updateNumber() { layer.querySelector('.number-preview').textContent = current.value || '—'; layer.querySelector('.number-preview').classList.toggle('replace-ready', current.fresh); layer.querySelector('.picker-error').textContent = ''; }
    function openDate(input) {
        let fallback = input.name === 'endDate' ? window.App.getBook().ui.day : C.iso(window.__TEST_NOW ? new Date(window.__TEST_NOW) : new Date());
        let value = C.validDate(input.value) ? input.value : C.validDate(fallback) ? fallback : C.iso(new Date());
        current = { kind: 'date', input, value, month: value.slice(0, 7) };
        paintDate();
    }
    function paintDate() {
        let s = current, title = s.input.name === 'endDate' ? 'Дата ухода' : 'Дата получения', m = s.month, first = (new Date(m + '-01T12:00:00').getDay() + 6) % 7, count = new Date(+m.slice(0, 4), +m.slice(5), 0).getDate(), label = new Date(m + '-01T12:00:00').toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' });
        host(heading(title) + '<div class="date-month-row"><button type="button" data-date-move="-1" aria-label="Предыдущий месяц">‹</button><strong>' + esc(label) + '</strong><button type="button" data-date-move="1" aria-label="Следующий месяц">›</button></div><div class="date-grid">' + ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'].map(x => '<span class="subtle">' + x + '</span>').join('') + '<span></span>'.repeat(first) + Array.from({ length: count }, (_, i) => { let d = m + '-' + pad(i + 1); return '<button type="button" data-date-value="' + d + '" class="' + (d === s.value ? 'selected' : '') + '" aria-pressed="' + (d === s.value) + '">' + (i + 1) + '</button>'; }).join('') + '</div>' + (s.input.name === 'endDate' ? '<div class="picker-presets"><button type="button" data-date-shift="0">В тот же день</button><button type="button" data-date-shift="1">На следующий день</button></div>' : '') + footer(s.input.name === 'endDate'));
        layer.querySelectorAll('[data-date-move]').forEach(b => b.onclick = () => { let d = new Date(current.month + '-01T12:00:00'); d.setMonth(d.getMonth() + Number(b.dataset.dateMove)); if (d.getFullYear() < 1900 || d.getFullYear() > 2200)
            return; current.month = C.iso(d).slice(0, 7); paintDate(); });
        layer.querySelectorAll('[data-date-value]').forEach(b => b.onclick = () => { current.value = b.dataset.dateValue; layer.querySelectorAll('[data-date-value]').forEach(el => { let selected = el === b; el.classList.toggle('selected', selected); el.setAttribute('aria-pressed', String(selected)); }); });
        layer.querySelectorAll('[data-date-shift]').forEach(b => b.onclick = () => { let d = window.App.getBook().ui.day; current.value = C.nextDate(d, Number(b.dataset.dateShift)); current.month = current.value.slice(0, 7); paintDate(); });
    }
    function apply() {
        if (!current)
            return;
        if (current.kind === 'time') {
            readWheels();
            setValue(current.parts.map(pad).join(':'));
        }
        else if (current.kind === 'date')
            setValue(current.value);
        else {
            let s = current, value = s.value.replace(/,$/, '');
            try {
                if (!value) {
                    if (s.config.min)
                        throw Error('Укажите год от 1900 до 2200');
                    setValue('');
                    return;
                }
                let n = C.scaled(value, s.config.places, s.config.max);
                if (s.config.min && n < s.config.min)
                    throw Error('Год: от 1900 до 2200');
                setValue(value);
            }
            catch (e) {
                layer.querySelector('.picker-error').textContent = e.message;
            }
        }
    }
    document.addEventListener('click', e => { let input = e.target.closest('input.touch-value'); if (input) {
        e.preventDefault();
        open(input);
    } });
    document.addEventListener('keydown', e => {
        if (!current) {
            if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('input.touch-value')) {
                e.preventDefault();
                open(e.target);
            }
            return;
        }
        if (e.key === 'Escape') {
            e.preventDefault();
            e.stopImmediatePropagation();
            close();
        }
        if (e.key === 'Tab') {
            let all = [...layer.querySelectorAll('button:not([disabled]):not([tabindex="-1"]),[tabindex="0"]')], index = all.indexOf(document.activeElement);
            if (e.shiftKey && index <= 0) {
                e.preventDefault();
                all[all.length - 1].focus();
            }
            else if (!e.shiftKey && index === all.length - 1) {
                e.preventDefault();
                all[0].focus();
            }
        }
    });
    new MutationObserver(() => decorate()).observe(document.getElementById('app'), { childList: true, subtree: true });
    new MutationObserver(() => decorate()).observe(document.getElementById('dialog-layer'), { childList: true, subtree: true });
    decorate();
    window.ValuePicker = { back: close, isOpen: () => !!current };
})();
