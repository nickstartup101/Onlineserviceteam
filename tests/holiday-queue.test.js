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

test('weekend shifts follow the active Monday while preserving fixed and manual slots', async () => {
    const ctx = contextFor(['schedule.js', 'weekend-shift-sync.js']);
    const warnings = [];
    ctx.console = { warn: message => warnings.push(message), error: console.error, log() {} };
    ctx.firebaseDB = { async getDocument() { return null; } };
    ctx.window.fixedShiftsConfig = [{ nameLao: 'Fixed', fixedShift: 'shift2' }];
    const manager = vm.runInContext('Object.create(WeekendShiftSyncManager.prototype)', ctx);
    Object.assign(manager, { ready: true, syncLog: [] });
    const sheet = { id: 'main', monthKey: '2027-01', data: {
        '2027-01-02': { shift1: ['A'], shift2: ['Fixed', 'ສຸລິຍະສັກ'], shift3: ['Old'] },
        '2027-01-03': { shift1: ['B'], shift2: ['Manual', ''], shift3: ['Old'],
            _manual_locks: { shift2: { 0: true, 1: true } } },
        '2027-01-04': { shift1: ['A', 'B'], shift2: ['ໄກສະຫວາດ', 'ແພັກເກີ້'], shift3: ['ສຸລິຍະສັກ', 'ສີຊົມພູ'] }
    } };
    ctx.window.scheduleSheets = [sheet];
    await manager.syncWeekendShifts(sheet, '2027-01', 'main');
    const sat = sheet.data['2027-01-02'];
    const sun = sheet.data['2027-01-03'];
    assert.deepEqual(Array.from(sat.shift3), ['ສຸລິຍະສັກ', 'ສີຊົມພູ']);
    assert.deepEqual(Array.from(sat.shift2), ['Fixed', 'ໄກສະຫວາດ', 'ແພັກເກີ້']);
    assert.deepEqual(Array.from(sun.shift3), ['ສຸລິຍະສັກ', 'ສີຊົມພູ']);
    assert.deepEqual(Array.from(sun.shift2), ['Manual', '', 'ໄກສະຫວາດ', 'ແພັກເກີ້']);
    assert.deepEqual(Array.from(sat.shift1), ['A']);
    assert.deepEqual(Array.from(sun.shift1), ['B']);
    await manager.syncWeekendShifts(sheet, '2027-01', 'main');
    assert.equal(warnings.filter(message => message.includes('main_2027-02')).length, 1);
    assert.equal(new Set([...sat.shift1, ...sat.shift2, ...sat.shift3].filter(Boolean)).size,
        [...sat.shift1, ...sat.shift2, ...sat.shift3].filter(Boolean).length);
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
