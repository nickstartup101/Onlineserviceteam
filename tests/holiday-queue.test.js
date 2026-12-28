const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function contextFor(files, elements = {}) {
    const window = { users: [], showToast() {} };
    const context = vm.createContext({
        window, console, setTimeout() {},
        document: {
            getElementById(id) { return elements[id] || null; },
            addEventListener() {}
        }
    });
    for (const file of files) {
        vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', file), 'utf8'), context);
    }
    return context;
}

function fakeFirestore(records, failCommit = false) {
    const writes = [];
    let queries = 0;
    let id = 0;
    const collection = {
        doc() { return { id: `new-${++id}` }; },
        where() { return this; },
        limit() { return this; },
        startAfter(doc) { this.offset = doc.index + 1; return this; },
        async get() {
            queries++;
            const start = this.offset || 0;
            this.offset = 0;
            return { docs: records.slice(start, start + 100).map((data, i) => ({
                id: `doc-${start + i}`, index: start + i, data: () => data
            })) };
        }
    };
    return {
        writes, get queries() { return queries; },
        collection() { return collection; },
        batch() {
            const pending = [];
            return {
                set(ref, data) { pending.push({ ref, data }); },
                async commit() {
                    if (failCommit) throw new Error('offline');
                    writes.push(...pending);
                }
            };
        }
    };
}

test('two nested holidays save atomically and retain assignments through collapse', async () => {
    const elements = {
        holidayTitleInput: { value: '' }, holidayStartDateInput: { value: '' },
        holidayEndDateInput: { value: '' }, batchStagedQueueContainer: { innerHTML: '' },
        batchQueueCountBadge: { textContent: '' },
        holidayModal: { classList: { add() {} }, querySelectorAll: () => [] }
    };
    const ctx = contextFor(['holiday-batch-manager.js'], elements);
    ctx.window.users = [{ nameLao: 'Alice' }, { nameLao: 'Bob' }, { nameLao: 'Admin', role: 'SUPER_ADMIN' }];
    const db = fakeFirestore([]);
    const manager = vm.runInContext('Object.create(HolidayBatchManager.prototype)', ctx);
    Object.assign(manager, { db, holidayQueue: [], saving: false });
    let refreshes = 0;
    ctx.window.renderScheduleTable = async () => { refreshes++; };

    function add(title, start, end) {
        elements.holidayTitleInput.value = title;
        elements.holidayStartDateInput.value = start;
        elements.holidayEndDateInput.value = end;
        manager.addHolidayToQueue();
    }
    add('New Year', '2026-12-31', '2027-01-02');
    manager.addAssignment(0);
    manager.updateAssignment(0, 0, 'employee', 'Alice');
    manager.updateAssignment(0, 0, 'date', '2027-01-01');
    manager.updateAssignment(0, 0, 'shift', 'shift2');
    manager.toggleHoliday(0);
    add('Festival', '2027-01-05', '2027-01-05');
    manager.addAssignment(1);
    manager.updateAssignment(1, 0, 'employee', 'Bob');
    manager.updateAssignment(1, 0, 'shift', 'shift3');
    assert.match(elements.batchStagedQueueContainer.innerHTML, /ຂະຫຍາຍ/);
    assert.doesNotMatch(elements.batchStagedQueueContainer.innerHTML, />Admin<\/option>/);
    await manager.saveBatchToFirestore();
    assert.equal(db.writes.length, 2);
    assert.deepEqual(JSON.parse(JSON.stringify(db.writes[0].data.duty_assignments)), { '2027-01-01_shift2': ['Alice'] });
    assert.deepEqual(JSON.parse(JSON.stringify(db.writes[1].data.duty_assignments)), { '2027-01-05_shift3': ['Bob'] });
    assert.equal(manager.holidayQueue.length, 0);
    assert.equal(refreshes, 1);
});

test('invalid assignments and failed batch do not clear the queue', async () => {
    const elements = {
        batchStagedQueueContainer: { innerHTML: '' }, batchQueueCountBadge: { textContent: '' },
        holidayModal: { classList: { add() {} }, querySelectorAll: () => [] }
    };
    const ctx = contextFor(['holiday-batch-manager.js'], elements);
    const manager = vm.runInContext('Object.create(HolidayBatchManager.prototype)', ctx);
    Object.assign(manager, {
        db: fakeFirestore([], true), saving: false,
        holidayQueue: [{ title: 'Holiday', start_date: '2027-01-01', end_date: '2027-01-02', assignments: [
            { date: '2027-01-03', shift: 'shift1', employee: 'Alice' }
        ] }]
    });
    await manager.saveBatchToFirestore();
    assert.equal(manager.holidayQueue.length, 1);
    manager.holidayQueue[0].assignments[0].date = '2027-01-01';
    await manager.saveBatchToFirestore();
    assert.equal(manager.holidayQueue.length, 1);
    assert.equal(manager.db.writes.length, 0);
});

test('calendar loads every page, overlaps months, and reads legacy duty formats', async () => {
    const ctx = contextFor(['holiday-duty-manager.js']);
    const manager = vm.runInContext('Object.create(HolidayDutyManager.prototype)', ctx);
    const records = Array.from({ length: 100 }, () => ({
        locked: true, name: 'Other', start_date: '2026-01-01', end_date: '2026-01-01'
    }));
    records.push({
        name_lao: 'New Year', start_date: '2026-12-31', end_date: '2027-01-02',
        duty_assignments: { '2027-01-01_shift2': ['Alice'], '2027-01-02_shift3': ['Bob'] }
    }, {
        name: 'Legacy', start_date: '2027-01-01', end_date: '2027-01-01',
        locked_staff: ['Carol'], assigned_shift: 'shift1'
    });
    manager.db = fakeFirestore(records);
    const sheet = { data: { '2027-01-01': { shift1: ['Locked', '', ''], shift2: ['Alice'], shift3: [] } } };
    const names = await manager.injectDutiesToSchedule(sheet, '2027-01');
    assert.equal(manager.db.queries, 2);
    assert.deepEqual(Array.from(names['2027-01-01']), ['New Year', 'Legacy']);
    assert.deepEqual(Array.from(names['2027-01-02']), ['New Year']);
    assert.deepEqual(Array.from(sheet.data['2027-01-01'].shift1), ['Locked', '', '', 'Carol']);
    assert.deepEqual(Array.from(sheet.data['2027-01-01'].shift2), ['Alice']);
    assert.deepEqual(Array.from(sheet.data['2027-01-02'].shift3), ['Bob']);
});

test('renderer displays holiday banner and overflow assignments without changing the sheet', async () => {
    const elements = { scheduleTableBody: { innerHTML: '' } };
    const ctx = contextFor(['holiday-duty-manager.js', 'schedule.js'], elements);
    const manager = vm.runInContext('Object.create(HolidayDutyManager.prototype)', ctx);
    manager.ready = true;
    manager.db = fakeFirestore([{
        name: 'Festival', start_date: '2027-01-02', end_date: '2027-01-02',
        duty_assignments: { '2027-01-02_shift1': ['Extra'] }
    }]);
    ctx.window.holidayDutyManager = manager;
    const sheet = { id: 'one', monthKey: '2027-01', data: {
        '2027-01-02': { shift1: ['A', 'B', 'C'], shift2: ['Locked'], shift3: [] }
    } };
    ctx.window.scheduleSheets = [sheet];
    ctx.window.activeSheetId = 'one';
    ctx.window.currentUser = { role: 'SUPER_ADMIN' };
    let protectedDates;
    ctx.window.weekendShiftSyncManager = {
        ready: true,
        async syncWeekendShifts(target, month, group, dates) { protectedDates = dates; return 0; }
    };
    const before = JSON.stringify(sheet.data);
    await ctx.window.renderScheduleTable();
    assert.match(elements.scheduleTableBody.innerHTML, /ວັນພັກ Festival \(2027-01-02\)/);
    assert.match(elements.scheduleTableBody.innerHTML, />Extra<\/span>/);
    assert.match(elements.scheduleTableBody.innerHTML, /grid-template-rows: repeat\(2,/);
    assert.ok(protectedDates['2027-01-02']);
    assert.equal(JSON.stringify(sheet.data), before);
});

test('weekend sync skips protected holidays but continues on ordinary weekends', async () => {
    const ctx = contextFor(['weekend-shift-sync.js']);
    ctx.firebaseDB = {
        async getDocument() {
            return { data: { '2027-01-04': { shift1: ['Next'], shift2: [], shift3: [] } } };
        }
    };
    const manager = vm.runInContext('Object.create(WeekendShiftSyncManager.prototype)', ctx);
    Object.assign(manager, { ready: true, syncLog: [] });
    const sheet = { data: {
        '2027-01-02': { shift1: ['Locked'], shift2: [], shift3: [] },
        '2027-01-03': { shift1: ['Old'], shift2: [], shift3: [] }
    } };
    await manager.syncWeekendShifts(sheet, '2027-01', 'main', { '2027-01-02': true });
    assert.deepEqual(Array.from(sheet.data['2027-01-02'].shift1), ['Locked']);
    assert.deepEqual(Array.from(sheet.data['2027-01-03'].shift1), ['Next']);
});

test('weekends meet quotas from Monday pools and retain fixed and manual slots', async () => {
    const ctx = contextFor(['schedule.js', 'weekend-shift-sync.js']);
    const warnings = [];
    ctx.console = { warn: message => warnings.push(message), error: console.error, log() {} };
    ctx.firebaseDB = { async getDocument() { return null; } };
    ctx.window.users = ['L1', 'L2', 'L3', 'L4'].map(nameLao => ({ nameLao, isLeader: true }));
    ctx.window.fixedShiftsConfig = [{ nameLao: 'L2', fixedShift: 'shift2' }];
    const manager = vm.runInContext('Object.create(WeekendShiftSyncManager.prototype)', ctx);
    Object.assign(manager, { ready: true, syncLog: [] });
    const sheet = { id: 'main', monthKey: '2027-01', data: {
        '2027-01-02': { shift1: ['ສົນທະຍາ'], shift2: ['L2', 'ສຸລິຍະສັກ'], shift3: ['Old'],
            _manual_locks: { shift1: { 0: true } } },
        '2027-01-03': { shift1: ['ບຸນຮັກ'], shift2: ['Manual', ''], shift3: ['Old'],
            _manual_locks: { shift1: { 0: true }, shift2: { 0: true, 1: true } } },
        '2027-01-04': { shift1: ['L1', 'L4', 'ສົນທະຍາ', 'ບຸນຮັກ'],
            shift2: ['L2', 'ໄກສະຫວາດ', 'ແພັກເກີ້', 'Other'],
            shift3: ['L3', 'ສຸລິຍະສັກ', 'ສີຊົມພູ'] }
    } };
    ctx.window.scheduleSheets = [sheet];
    await manager.syncWeekendShifts(sheet, '2027-01', 'main');
    const sat = sheet.data['2027-01-02'];
    const sun = sheet.data['2027-01-03'];
    for (const day of [sat, sun]) {
        for (const shift of ['shift1', 'shift2', 'shift3']) {
            const names = day[shift].filter(Boolean);
            assert.equal(names.filter(name => /^L[1-4]$/.test(name)).length, 1);
            const targetStaff = shift === 'shift1' || (shift === 'shift3' && day === sat) ? 1 : 2;
            assert.equal(names.filter(name => !/^L[1-4]$/.test(name)).length, targetStaff);
        }
        assert.ok(day.shift3.filter(name => !/^L[1-4]$/.test(name))
            .every(name => sheet.data['2027-01-04'].shift3.includes(name)));
        const all = [...day.shift1, ...day.shift2, ...day.shift3].filter(Boolean);
        assert.equal(new Set(all).size, all.length);
    }
    assert.ok(sun.shift3.includes('ສຸລິຍະສັກ'));
    assert.ok(sun.shift3.includes('ສີຊົມພູ'));
    assert.equal(sat.shift2[0], 'L2');
    assert.equal(sat.shift1[0], 'ສົນທະຍາ');
    assert.equal(sun.shift1[0], 'ບຸນຮັກ');
    assert.equal(sun.shift2[0], 'Manual');
    assert.equal(sun.shift2[1], '');
    const before = JSON.stringify(sheet.data);
    await manager.syncWeekendShifts(sheet, '2027-01', 'main');
    assert.equal(JSON.stringify(sheet.data), before);
    assert.equal(warnings.filter(message => message.includes('main_2027-02')).length, 1);
});

test('cross-month weekend sync uses the matching sheet and does not touch protected holidays', async () => {
    const ctx = contextFor(['schedule.js', 'weekend-shift-sync.js']);
    ctx.firebaseDB = { async getDocument() { return null; } };
    const manager = vm.runInContext('Object.create(WeekendShiftSyncManager.prototype)', ctx);
    Object.assign(manager, { ready: true, syncLog: [] });
    const current = { id: 'january', status: 'DRAFT', monthKey: '2027-01', data: {
        '2027-01-30': { shift1: [], shift2: ['Holiday'], shift3: [] },
        '2027-01-31': { shift1: [], shift2: [], shift3: ['Old'] }
    } };
    ctx.window.scheduleSheets = [current, { id: 'february', status: 'DRAFT', monthKey: '2027-02',
        data: { '2027-02-01': { shift1: ['A'], shift2: ['B'], shift3: ['C'] } } }];
    await manager.syncWeekendShifts(current, '2027-01', 'main', { '2027-01-30': true });
    assert.deepEqual(Array.from(current.data['2027-01-30'].shift2), ['Holiday']);
    assert.deepEqual(Array.from(current.data['2027-01-31'].shift3), ['C']);
});

test('weekend selection rotates eligible leaders and staff fairly across the month', async () => {
    const ctx = contextFor(['schedule.js', 'weekend-shift-sync.js']);
    ctx.window.users = ['L1', 'L2', 'L3', 'L4'].map(nameLao => ({ nameLao, isLeader: true }));
    ctx.firebaseDB = { async getDocument() { return null; } };
    const manager = vm.runInContext('Object.create(WeekendShiftSyncManager.prototype)', ctx);
    Object.assign(manager, { ready: true, syncLog: [] });
    const sheet = { id: 'fair', monthKey: '2027-01', data: {} };
    const monday = {
        shift1: ['L1', 'L4', 'D1', 'D2', 'D3', 'D4'],
        shift2: ['L2', 'T1', 'T2', 'T3', 'T4'],
        shift3: ['L3', 'N1', 'N2', 'N3', 'N4']
    };
    for (const date of ['04', '11', '18', '25']) sheet.data[`2027-01-${date}`] = monday;
    await manager.syncWeekendShifts(sheet, '2027-01', 'main', { '2027-01-30': true, '2027-01-31': true });
    const counts = {};
    for (const date of ['02', '03', '09', '10', '16', '17', '23', '24']) {
        const day = sheet.data[`2027-01-${date}`];
        const names = [...day.shift1, ...day.shift2, ...day.shift3].filter(Boolean);
        assert.equal(new Set(names).size, names.length);
        for (const shift of ['shift1', 'shift2', 'shift3']) {
            assert.equal(day[shift].filter(name => /^L/.test(name)).length, 1);
            const isSaturday = ['02', '09', '16', '23'].includes(date);
            const targetStaff = shift === 'shift1' || (shift === 'shift3' && isSaturday) ? 1 : 2;
            assert.equal(day[shift].filter(name => name && !/^L/.test(name)).length, targetStaff);
        }
        names.forEach(name => { counts[name] = (counts[name] || 0) + 1; });
    }
    for (const name of ['L1', 'L2', 'L3', 'L4']) assert.equal(counts[name], 6);
    for (const name of ['T1', 'T2', 'T3', 'T4']) assert.equal(counts[name], 4);
    for (const name of ['N1', 'N2', 'N3', 'N4']) assert.equal(counts[name], 3);
    for (const name of ['D1', 'D2', 'D3', 'D4']) assert.equal(counts[name], 2);
    const firstSaturday = sheet.data['2027-01-02'].shift3.filter(name => /^N/.test(name));
    const firstSunday = sheet.data['2027-01-03'].shift3.filter(name => /^N/.test(name));
    assert.ok(firstSaturday.every(name => !firstSunday.includes(name)));
    const once = JSON.stringify(sheet.data);
    await manager.syncWeekendShifts(sheet, '2027-01', 'main', { '2027-01-30': true, '2027-01-31': true });
    assert.equal(JSON.stringify(sheet.data), once);
});

test('night cooldown prioritizes alternatives to weekday, holiday and locked Monday duties', async () => {
    const ctx = contextFor(['schedule.js', 'weekend-shift-sync.js']);
    ctx.console = { warn() {}, error: console.error, log() {} };
    ctx.firebaseDB = { async getDocument() { return null; } };
    ctx.window.users = ['L1', 'L2', 'L3'].map(nameLao => ({ nameLao, isLeader: true }));
    const manager = vm.runInContext('Object.create(WeekendShiftSyncManager.prototype)', ctx);
    Object.assign(manager, { ready: true, syncLog: [] });
    const sheet = { id: 'cooldown', monthKey: '2027-01', data: {
        '2027-01-09': { shift1: [], shift2: [], shift3: ['P3'] },
        '2027-01-10': { shift1: [], shift2: [], shift3: ['P3'] },
        '2027-01-11': { shift1: [], shift2: [], shift3: ['P1'] },
        '2027-01-14': { shift1: [], shift2: [], shift3: [] },
        '2027-01-18': { shift1: ['L1', 'D1', 'D2'], shift2: ['L2', 'T1', 'T2'],
            shift3: ['L3', 'P1', 'P2', 'P6', 'P3', 'P4', 'P5'],
            _manual_locks: { shift3: { 2: true } } }
    } };
    const protectedDates = { '2027-01-02': true, '2027-01-03': true, '2027-01-09': true,
        '2027-01-10': true, '2027-01-14': true };
    const protectedDays = { '2027-01-14': { shift1: [], shift2: [], shift3: ['P6'] } };
    const monday = JSON.stringify(sheet.data['2027-01-18']);
    await manager.syncWeekendShifts(sheet, '2027-01', 'main', protectedDates, protectedDays);
    const saturday = sheet.data['2027-01-16'].shift3.filter(name => /^P/.test(name));
    const sunday = sheet.data['2027-01-17'].shift3.filter(name => /^P/.test(name));
    assert.equal(saturday.length, 1);
    assert.equal(sunday.length, 2);
    assert.ok([...saturday, ...sunday].every(name => ['P3', 'P4', 'P5'].includes(name)));
    assert.ok(!sunday.includes(saturday[0]));
    assert.equal(JSON.stringify(sheet.data['2027-01-18']), monday);
    const once = JSON.stringify(sheet.data);
    await manager.syncWeekendShifts(sheet, '2027-01', 'main', protectedDates, protectedDays);
    assert.equal(JSON.stringify(sheet.data), once);
});

test('night cooldown reads preceding weekday holiday duties across the month boundary', async () => {
    const ctx = contextFor(['schedule.js', 'weekend-shift-sync.js']);
    ctx.console = { warn() {}, error: console.error, log() {} };
    ctx.firebaseDB = { async getDocument() { return null; } };
    ctx.window.users = ['L1', 'L2', 'L3'].map(nameLao => ({ nameLao, isLeader: true }));
    ctx.window.holidayDutyManager = { ready: true, async injectDutiesToSchedule(projection, month) {
        if (month === '2026-12') projection.data['2026-12-30'] = { shift3: ['P2'] };
        return {};
    } };
    const manager = vm.runInContext('Object.create(WeekendShiftSyncManager.prototype)', ctx);
    Object.assign(manager, { ready: true, syncLog: [] });
    const previous = { id: 'dec', monthKey: '2026-12', data: {
        '2026-12-28': { shift1: [], shift2: [], shift3: ['P1'] }
    } };
    const sheet = { id: 'jan', monthKey: '2027-01', data: {
        '2027-01-04': { shift1: ['L1', 'D1'], shift2: ['L2', 'T1', 'T2'],
            shift3: ['L3', 'P1', 'P2', 'P3', 'P4'] }
    } };
    ctx.window.scheduleSheets = [previous, sheet];
    await manager.syncWeekendShifts(sheet, '2027-01', 'main');
    assert.deepEqual(Array.from(sheet.data['2027-01-02'].shift3).filter(name => /^P/.test(name)), ['P3']);
    assert.deepEqual(Array.from(previous.data['2026-12-28'].shift3), ['P1']);
    assert.equal(previous.data['2026-12-30'], undefined);
});

test('night cooldown reads locked next-Monday shifts across the month boundary', async () => {
    const ctx = contextFor(['schedule.js', 'weekend-shift-sync.js']);
    ctx.console = { warn() {}, error: console.error, log() {} };
    ctx.firebaseDB = { async getDocument() { return null; } };
    ctx.window.users = ['L1', 'L2', 'L3'].map(nameLao => ({ nameLao, isLeader: true }));
    const manager = vm.runInContext('Object.create(WeekendShiftSyncManager.prototype)', ctx);
    Object.assign(manager, { ready: true, syncLog: [] });
    const sheet = { id: 'jan', monthKey: '2027-01', data: {
        '2027-01-25': { shift1: [], shift2: [], shift3: ['P1'] }
    } };
    const next = { id: 'feb', monthKey: '2027-02', data: {
        '2027-02-01': { shift1: ['L1', 'D1'], shift2: ['L2', 'T1', 'T2'],
            shift3: ['L3', 'P1', 'P2', 'P3', 'P4', 'P5'],
            _manual_locks: { shift3: { 2: true } } }
    } };
    ctx.window.scheduleSheets = [sheet, next];
    const skipEarlier = Object.fromEntries(['02', '03', '09', '10', '16', '17', '23', '24']
        .map(date => [`2027-01-${date}`, true]));
    const before = JSON.stringify(next.data);
    await manager.syncWeekendShifts(sheet, '2027-01', 'main', skipEarlier);
    const saturday = sheet.data['2027-01-30'].shift3.filter(name => /^P/.test(name));
    const sunday = sheet.data['2027-01-31'].shift3.filter(name => /^P/.test(name));
    assert.deepEqual(Array.from(saturday), ['P3']);
    assert.deepEqual(Array.from(sunday), ['P4', 'P5']);
    assert.equal(JSON.stringify(next.data), before);
});

test('night cooldown preserves locked weekend duties and fills an unavoidable shortage', async () => {
    const ctx = contextFor(['schedule.js', 'weekend-shift-sync.js']);
    ctx.console = { warn() {}, error: console.error, log() {} };
    ctx.firebaseDB = { async getDocument() { return null; } };
    ctx.window.users = ['L1', 'L2', 'L3'].map(nameLao => ({ nameLao, isLeader: true }));
    const manager = vm.runInContext('Object.create(WeekendShiftSyncManager.prototype)', ctx);
    Object.assign(manager, { ready: true, syncLog: [] });
    const sheet = { id: 'shortage', monthKey: '2027-01', data: {
        '2027-01-09': { shift1: [], shift2: [], shift3: ['P1'], _manual_locks: { shift3: { 0: true } } },
        '2027-01-04': { shift1: [], shift2: [], shift3: ['P1', 'P2'] },
        '2027-01-11': { shift1: ['L1', 'D1'], shift2: ['L2', 'T1', 'T2'],
            shift3: ['L3', 'P1', 'P2'], _manual_locks: { shift3: { 1: true } } }
    } };
    await manager.syncWeekendShifts(sheet, '2027-01', 'main', { '2027-01-02': true, '2027-01-03': true });
    assert.equal(sheet.data['2027-01-09'].shift3[0], 'P1');
    assert.deepEqual(Array.from(sheet.data['2027-01-10'].shift3).filter(name => /^P/.test(name)).sort(), ['P1', 'P2']);
    assert.equal(sheet.data['2027-01-11'].shift3[1], 'P1');
});

test('overlapping syncs share a run, while changed input is processed afterward', async () => {
    const ctx = contextFor(['schedule.js', 'weekend-shift-sync.js']);
    const messages = [];
    let toasts = 0;
    ctx.console = { warn() {}, error: console.error, log: message => messages.push(message) };
    ctx.window.showToast = () => { toasts++; };
    ctx.window.users = ['L1', 'L2', 'L3'].map(nameLao => ({ nameLao, isLeader: true }));
    let release, started;
    const waiting = new Promise(resolve => { release = resolve; });
    const entered = new Promise(resolve => { started = resolve; });
    ctx.firebaseDB = { async getDocument(collection, id) {
        if (id === 'main_2026-12') { started(); await waiting; }
        return null;
    } };
    const manager = vm.runInContext('Object.create(WeekendShiftSyncManager.prototype)', ctx);
    Object.assign(manager, { ready: true, syncLog: [] });
    const originalRun = manager.runWeekendSync.bind(manager);
    let runs = 0;
    manager.runWeekendSync = (...args) => { runs++; return originalRun(...args); };
    const sheet = { id: 'concurrent', monthKey: '2027-01', data: {
        '2027-01-04': { shift1: ['L1', 'D1'], shift2: ['L2', 'T1', 'T2'],
            shift3: ['L3', 'P1', 'P2', 'P3'] }
    } };
    const originalData = JSON.stringify(sheet.data);
    const first = manager.syncWeekendShifts(sheet, '2027-01', 'main');
    await entered;
    const same = manager.syncWeekendShifts(sheet, '2027-01', 'main');
    release();
    const results = await Promise.all([first, same]);
    assert.ok(results[0] > 0);
    assert.equal(results[1], 0);
    assert.equal(runs, 1);
    manager.showSyncStatus(sheet, '2027-01', 'main');
    assert.equal(toasts, 1);
    assert.equal(messages.filter(message => message.includes('weekend days synced')).length, 1);
    sheet.data = JSON.parse(originalData);
    assert.ok(await manager.syncWeekendShifts(sheet, '2027-01', 'main') > 0);
    manager.showSyncStatus(sheet, '2027-01', 'main');
    assert.equal(toasts, 1);
    assert.equal(messages.filter(message => message.includes('weekend days synced')).length, 1);

    let releaseChanged, enteredChanged;
    const waitingChanged = new Promise(resolve => { releaseChanged = resolve; });
    const startedChanged = new Promise(resolve => { enteredChanged = resolve; });
    ctx.firebaseDB.getDocument = async (collection, id) => {
        if (id === 'main_2026-12') { enteredChanged(); await waitingChanged; }
        return null;
    };
    const pending = manager.syncWeekendShifts(sheet, '2027-01', 'main');
    await startedChanged;
    sheet.data['2027-01-04'].shift3.push('P4');
    const changed = manager.syncWeekendShifts(sheet, '2027-01', 'main');
    releaseChanged();
    await Promise.all([pending, changed]);
    assert.equal(runs, 4);
});

test('missing next-month warnings remain deduplicated after a schedule appears and disappears', async () => {
    const ctx = contextFor(['schedule.js', 'weekend-shift-sync.js']);
    const warnings = [];
    ctx.console = { warn: message => warnings.push(message), error: console.error, log() {} };
    ctx.firebaseDB = { async getDocument() { return null; } };
    const manager = vm.runInContext('Object.create(WeekendShiftSyncManager.prototype)', ctx);
    Object.assign(manager, { ready: true, syncLog: [] });
    const sheet = { id: 'jan', monthKey: '2027-01', data: {} };
    const skipEarlier = Object.fromEntries(['02', '03', '09', '10', '16', '17', '23', '24']
        .map(date => [`2027-01-${date}`, true]));
    ctx.window.scheduleSheets = [sheet];
    await manager.syncWeekendShifts(sheet, '2027-01', 'main', skipEarlier);
    const next = { id: 'feb', monthKey: '2027-02', data: {
        '2027-02-01': { shift1: [], shift2: [], shift3: [] }
    } };
    ctx.window.scheduleSheets.push(next);
    await manager.syncWeekendShifts(sheet, '2027-01', 'main', skipEarlier);
    ctx.window.scheduleSheets.pop();
    await manager.syncWeekendShifts(sheet, '2027-01', 'main', skipEarlier);
    assert.equal(warnings.filter(message => message.includes('main_2027-02')).length, 1);
});

test('a failed overlapping sync releases the in-flight guard for retry', async () => {
    const ctx = contextFor(['weekend-shift-sync.js']);
    ctx.console = { warn() {}, error: console.error, log() {} };
    let fail = true;
    ctx.firebaseDB = { async getDocument() {
        if (fail) throw new Error('offline');
        return null;
    } };
    const manager = vm.runInContext('Object.create(WeekendShiftSyncManager.prototype)', ctx);
    Object.assign(manager, { ready: true, syncLog: [] });
    const sheet = { id: 'retry', monthKey: '2027-01', data: {
        '2027-01-04': { shift1: [], shift2: [], shift3: [] }
    } };
    const results = await Promise.allSettled([
        manager.syncWeekendShifts(sheet, '2027-01', 'main'),
        manager.syncWeekendShifts(sheet, '2027-01', 'main')
    ]);
    assert.ok(results.every(result => result.status === 'rejected' && result.reason.message === 'offline'));
    fail = false;
    await assert.doesNotReject(manager.syncWeekendShifts(sheet, '2027-01', 'main'));
});

test('batch generation syncs months in order and reports one summary', async () => {
    const elements = {
        batchStartMonth: { value: '2027-01' }, batchMonthCount: { value: '2' },
        batchTargetGroupSelect: { value: 'GRP_MAIN_17' },
        batchMonthModal: { classList: { add() {} } }
    };
    const ctx = contextFor(['schedule.js'], elements);
    ctx.window.scheduleSheets = [{ id: 'march', monthKey: '2027-03', data: {} }];
    ctx.fetchScheduleSwapsFromCloud = async () => {};
    ctx.getPermanentStaffList = () => [];
    ctx.findPreviousMonthSheet = () => null;
    ctx.extractZigzagConfigFromSheet = () => null;
    ctx.getActiveSheet = () => null;
    ctx.generateMonthDataZigzag = () => ({});
    ctx.syncScheduleToSupabase = () => {};
    ctx.renderSheetDropdown = () => {};
    ctx.renderScheduleTable = async () => {};
    ctx.showToast = () => {};
    ctx.window.holidayDutyManager = { ready: true, async injectDutiesToSchedule() { return {}; } };
    const order = [];
    let active = 0, summaries = 0;
    ctx.window.weekendShiftSyncManager = {
        ready: true,
        async syncWeekendShifts(sheet) {
            assert.equal(active++, 0);
            await Promise.resolve();
            order.push(sheet.monthKey);
            active--;
            return 1;
        },
        showSyncStatus() { summaries++; }
    };
    await ctx.window.executeBatchMonthGenerate();
    assert.deepEqual(order, ['2027-01', '2027-02', '2027-03']);
    assert.equal(summaries, 1);
});

test('holiday assignments count towards rotation without changing the holiday', async () => {
    const ctx = contextFor(['schedule.js', 'weekend-shift-sync.js']);
    ctx.window.users = ['L1', 'L2', 'L3', 'L4'].map(nameLao => ({ nameLao, isLeader: true }));
    ctx.firebaseDB = { async getDocument() { return null; } };
    const manager = vm.runInContext('Object.create(WeekendShiftSyncManager.prototype)', ctx);
    Object.assign(manager, { ready: true, syncLog: [] });
    const sheet = { id: 'holiday', monthKey: '2027-01', data: {
        '2027-01-02': { shift1: ['Original'], shift2: [], shift3: [] },
        '2027-01-04': { shift1: ['L1', 'L4', 'D1'], shift2: ['L2', 'T1', 'T2'],
            shift3: ['L3', 'N1', 'N2', 'N3', 'N4'] }
    } };
    const holiday = { shift1: ['Original'], shift2: [], shift3: ['N1', 'N2'] };
    await manager.syncWeekendShifts(sheet, '2027-01', 'main', { '2027-01-02': true },
        { '2027-01-02': holiday });
    assert.deepEqual(Array.from(sheet.data['2027-01-02'].shift1), ['Original']);
    assert.deepEqual(Array.from(sheet.data['2027-01-03'].shift3).filter(name => /^N/.test(name)), ['N3', 'N4']);
    assert.deepEqual(holiday.shift3, ['N1', 'N2']);
});

test('a first-Sunday rotation avoids previous-month Saturday staff when counts tie', async () => {
    const ctx = contextFor(['schedule.js', 'weekend-shift-sync.js']);
    ctx.window.users = ['L1', 'L2', 'L3'].map(nameLao => ({ nameLao, isLeader: true }));
    ctx.firebaseDB = { async getDocument() { return null; } };
    const manager = vm.runInContext('Object.create(WeekendShiftSyncManager.prototype)', ctx);
    Object.assign(manager, { ready: true, syncLog: [] });
    const previous = { id: 'july', monthKey: '2027-07', status: 'DRAFT', data: {
        '2027-07-31': { shift1: [], shift2: [], shift3: ['N1', 'N2'] }
    } };
    const sheet = { id: 'august', monthKey: '2027-08', status: 'DRAFT', data: {
        '2027-08-02': { shift1: ['L1', 'D1'], shift2: ['L2', 'T1', 'T2'],
            shift3: ['L3', 'N1', 'N2', 'N3', 'N4'] }
    } };
    ctx.window.scheduleSheets = [previous, sheet];
    await manager.syncWeekendShifts(sheet, '2027-08', 'main');
    assert.deepEqual(Array.from(sheet.data['2027-08-01'].shift3).filter(name => /^N/.test(name)), ['N3', 'N4']);
});

test('unlocked staff on leave are not selected, while locked staff remain', () => {
    const ctx = contextFor(['schedule.js', 'weekend-shift-sync.js']);
    ctx.window.users = ['L1', 'L2', 'L3'].map(nameLao => ({ nameLao, isLeader: true }));
    ctx.window.getStaffLeaveInfo = name => ['Locked', 'N1'].includes(name);
    const manager = vm.runInContext('Object.create(WeekendShiftSyncManager.prototype)', ctx);
    const sheet = { id: 'leave', data: {
        '2027-01-02': { shift1: [], shift2: ['Locked'], shift3: [],
            _manual_locks: { shift2: { 0: true } } }
    } };
    const monday = { shift1: ['L1', 'D1'], shift2: ['L2', 'T1', 'T2'],
        shift3: ['L3', 'N1', 'N2', 'N3'] };
    manager.alignWeekendDay(sheet, '2027-01-02', monday, 6);
    assert.equal(sheet.data['2027-01-02'].shift2[0], 'Locked');
    assert.ok(!sheet.data['2027-01-02'].shift3.includes('N1'));
    assert.ok(sheet.data['2027-01-02'].shift3.includes('N2'));
    assert.ok(!sheet.data['2027-01-02'].shift3.includes('N3'));
});

test('Saturday Shift 3 retains fixed and manual staff above the reduced quota', () => {
    const ctx = contextFor(['schedule.js', 'weekend-shift-sync.js']);
    const warnings = [];
    ctx.console = { warn: message => warnings.push(message), error: console.error, log() {} };
    ctx.window.users = ['L1', 'L2', 'L3'].map(nameLao => ({ nameLao, isLeader: true }));
    ctx.window.fixedShiftsConfig = [{ nameLao: 'N1', fixedShift: 'shift3' }];
    const manager = vm.runInContext('Object.create(WeekendShiftSyncManager.prototype)', ctx);
    const sheet = { id: 'locked-saturday', data: {
        '2027-01-02': { shift1: [], shift2: [], shift3: ['L3', 'N1', 'N2'],
            _manual_locks: { shift3: { 0: true, 2: true } } }
    } };
    const monday = { shift1: ['L1', 'D1'], shift2: ['L2', 'T1', 'T2'], shift3: ['L3', 'N1', 'N2'] };
    manager.alignWeekendDay(sheet, '2027-01-02', monday, 6);
    assert.deepEqual(Array.from(sheet.data['2027-01-02'].shift3), ['L3', 'N1', 'N2']);
    assert.ok(warnings.some(message => message.includes('2027-01-02 shift3 requires 1 leader and 1 staff')));
});

test('conflicting locks remain unchanged even when they exceed a quota', async () => {
    const ctx = contextFor(['schedule.js', 'weekend-shift-sync.js']);
    const warnings = [];
    ctx.console = { warn: message => warnings.push(message), error: console.error, log() {} };
    ctx.window.users = ['L1', 'L2', 'L3'].map(nameLao => ({ nameLao, isLeader: true }));
    const manager = vm.runInContext('Object.create(WeekendShiftSyncManager.prototype)', ctx);
    const sheet = { id: 'locked', data: {
        '2027-01-02': { shift1: [], shift2: ['L2', 'T1', 'T2', 'T3'], shift3: ['T1'],
            _manual_locks: { shift2: { 0: true, 1: true, 2: true, 3: true }, shift3: { 0: true } } }
    } };
    const monday = { shift1: ['L1', 'D1'], shift2: ['L2', 'T1', 'T2', 'T3'], shift3: ['L3', 'N1', 'N2'] };
    manager.alignWeekendDay(sheet, '2027-01-02', monday, 6);
    assert.deepEqual(Array.from(sheet.data['2027-01-02'].shift2), ['L2', 'T1', 'T2', 'T3']);
    assert.equal(sheet.data['2027-01-02'].shift3[0], 'T1');
    assert.ok(warnings.some(message => message.includes('2027-01-02 shift2')));
});

test('the separate seven-person rotation is left untouched', async () => {
    const ctx = contextFor(['weekend-shift-sync.js']);
    const manager = vm.runInContext('Object.create(WeekendShiftSyncManager.prototype)', ctx);
    Object.assign(manager, { ready: true, syncLog: [] });
    const sheet = { id: 'seven', isG7GroupSheet: true, data: {
        '2027-01-02': { shift1: ['A'], shift2: ['B', 'C'], shift3: ['D', 'E'] }
    } };
    const before = JSON.stringify(sheet.data);
    assert.equal(await manager.syncWeekendShifts(sheet, '2027-01', 'contract'), 0);
    assert.equal(JSON.stringify(sheet.data), before);
    delete sheet.isG7GroupSheet;
    sheet.data['2027-01-02'].isG7Team = true;
    const legacy = JSON.stringify(sheet.data);
    assert.equal(await manager.syncWeekendShifts(sheet, '2027-01', 'contract'), 0);
    assert.equal(JSON.stringify(sheet.data), legacy);
});

test('an older delayed render cannot clear a newer month', async () => {
    const elements = { scheduleTableBody: { innerHTML: 'previous table' } };
    const ctx = contextFor(['schedule.js'], elements);
    const jan = { id: 'jan', monthKey: '2027-01', data: {} };
    const feb = { id: 'feb', monthKey: '2027-02', data: {} };
    ctx.window.scheduleSheets = [jan, feb];
    ctx.window.activeSheetId = 'jan';
    let release;
    let calls = 0;
    ctx.fetchScheduleSwapsFromCloud = () => ++calls === 1
        ? new Promise(resolve => { release = resolve; })
        : Promise.resolve();
    const first = ctx.window.renderScheduleTable();
    assert.equal(elements.scheduleTableBody.innerHTML, 'previous table');
    ctx.window.activeSheetId = 'feb';
    await ctx.window.renderScheduleTable();
    release();
    await first;
    assert.match(elements.scheduleTableBody.innerHTML, /28\/02\/2027/);
    assert.doesNotMatch(elements.scheduleTableBody.innerHTML, /31\/01\/2027/);
});

test('a manual cell edit remains protected on subsequent weekend sync', async () => {
    const ctx = contextFor(['schedule.js', 'weekend-shift-sync.js'], {
        scheduleTableBody: { innerHTML: '' }
    });
    const manager = vm.runInContext('Object.create(WeekendShiftSyncManager.prototype)', ctx);
    Object.assign(manager, { ready: true, syncLog: [] });
    const sheet = { id: 'one', monthKey: '2027-01', data: {
        '2027-01-02': { shift1: ['A'], shift2: ['Old'], shift3: ['C'] },
        '2027-01-04': { shift1: ['A'], shift2: ['Next'], shift3: ['C'] }
    } };
    ctx.window.scheduleSheets = [sheet];
    ctx.window.activeSheetId = 'one';
    await ctx.applyCellUpdate(sheet, '2027-01-02', 'shift2', 0, 'Manual');
    manager.alignWeekendDay(sheet, '2027-01-02', sheet.data['2027-01-04'], 6);
    assert.equal(sheet.data['2027-01-02'].shift2[0], 'Manual');
    assert.equal(sheet.data['2027-01-02']._manual_locks.shift2[0], true);
});

test('incomplete Monday data leaves weekend assignments intact', async () => {
    const ctx = contextFor(['weekend-shift-sync.js']);
    ctx.firebaseDB = { async getDocument() { return null; } };
    const manager = vm.runInContext('Object.create(WeekendShiftSyncManager.prototype)', ctx);
    Object.assign(manager, { ready: true, syncLog: [] });
    const sheet = { monthKey: '2027-01', data: {
        '2027-01-02': { shift1: ['A'], shift2: ['B'], shift3: ['C'] },
        '2027-01-04': { shift1: ['A'] }
    } };
    await manager.syncWeekendShifts(sheet, '2027-01', 'main');
    assert.deepEqual(Array.from(sheet.data['2027-01-02'].shift2), ['B']);
    assert.deepEqual(Array.from(sheet.data['2027-01-02'].shift3), ['C']);
});

test('zoom updates layout and keeps fallback scaling scrollable', () => {
    const display = { innerText: '' };
    const ctx = contextFor(['zoom-controller.js'], { zoomPercentDisplay: display });
    const controller = vm.runInContext('Object.create(ScheduleZoomController.prototype)', ctx);
    controller.table = { style: {}, offsetWidth: 820, offsetHeight: 2000 };
    Object.assign(controller, { minZoom: 0.5, maxZoom: 2.5 });
    ctx.CSS = { supports: () => true };
    controller.setZoom(1.5);
    assert.equal(controller.table.style.zoom, 1.5);
    assert.equal(display.innerText, '150%');
    controller.suspendLayout = true;
    controller.table.style.zoom = '1';
    controller.refreshLayout();
    assert.equal(controller.table.style.zoom, '1');
    controller.suspendLayout = false;
    ctx.CSS.supports = () => false;
    controller.refreshLayout();
    assert.equal(controller.table.style.transform, 'scale(1.5)');
    assert.equal(controller.table.style.marginRight, '410px');
    assert.equal(controller.table.style.marginBottom, '1000px');
});
