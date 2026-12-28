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
sync to avoid overwriting their existing schedule.
