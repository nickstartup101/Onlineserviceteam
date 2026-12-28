# Holiday queue quick test

Use an admin account and a test month. Holiday saves write to Firestore, so use
test data or a test project.

1. Open the schedule and select a month with a schedule.
2. Open **ກຳນົດວັນພັກພິເສດ & ປະຈຳການ**. Add two named holidays in that
   month using **ເພີ່ມວັນພັກໃນຄິວ**.
3. In each card, click **+ ເພີ່ມພະນັກງານ**, select an employee, shift and
   date inside the holiday. Add or remove rows as needed.
4. Collapse the first card with **ພັບ**, then expand it and verify its
   assignments are retained. The badge counts holiday cards.
5. Click **ບັນທຶກວັນພັກ & ປະຈຳການ** once. Check that each holiday date
   has a named banner and the selected staff appear in the selected shifts.
6. Reload and regenerate the month and verify the banners and assignments
   remain. Test a holiday crossing a month boundary in both months.
7. Check existing fixed/manual shifts remain present. Holiday assignments are
   a read-only display overlay, not edits to the underlying schedule; the
   overlaid cells cannot be dragged or edited in the schedule.
8. In Firestore, verify each new `holiday_locks` document contains only its own
   `duty_assignments` keyed by `YYYY-MM-DD_shiftN`. Existing records should
   continue to appear. If the save fails, the queue should remain available.

Automated checks: `node --test tests\holiday-queue.test.js`.
