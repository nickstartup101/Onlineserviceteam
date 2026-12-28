# Holiday duty and weekend sync

Add a holiday to the queue in the special-holiday modal, then add employee,
shift and date rows inside that holiday's card. Save the queue once to write
all holidays together. See [the quick test](BATCH_QUICK_TEST.md) for the full
verification checklist.

Holiday records in `holiday_locks` are loaded in pages and displayed for every
overlapping date. Existing holiday records and their duty assignments remain
supported. Assigned staff are displayed as a read-only overlay so that fixed
and manually edited schedule shifts are not replaced.

Weekend sync continues to use the next week's shifts on ordinary weekends.
During schedule rendering, dates marked as holidays are excluded from weekend
sync to avoid overwriting their existing schedule. Shift 2 targets one leader
and two technical staff on both days. Shift 3 targets one leader and one
technical staff member on Saturday, and one leader and two technical staff
on Sunday. Technicians are drawn from the corresponding Monday pool and
leaders from Monday or the configured roster.
Shift 1 targets one leader and one technical staff member, preserving the
generator's technical capacity. Selection rotates using weekend counts within
the month, including holiday assignments, and avoids consecutive-day repeats
when counts are equal. For Shift 3 technicians, nights in the preceding
Monday-Friday, the preceding Saturday, and locked next-Monday nights are
penalized before balance counts. If the Monday pool is too small, a repeat
can still be necessary to fill the quota. Unlocked staff on leave are not selected.
Fixed and manually edited cells take precedence; if locks or available staff
prevent a quota, the existing locks are retained and a warning is logged.
New manual cell edits are saved as protected slots in the schedule data.
The separate seven-person rotation is left unchanged.
Identical overlapping syncs share one run; missing next-month warnings are
emitted once per month and group during the session.
