'use server';
/**
 * Individual Daily Program: quasi-teaching activities and the office name.
 * A faculty member edits their own; the admin, or the chair of their department, may edit it too.
 */
import { redirect } from 'next/navigation';
import { canManageDept, deny, flash, requireUser } from '@/lib/auth';
import { activeTerm } from '@/lib/conflict';
import { DAYS } from '@/lib/constants';
import { db, sql } from '@/lib/db';
import { formTime, int, str } from '@/lib/format';
import { ensureIdpTables, MAX_QUASI } from '@/lib/idp';

const TIME = /^\d{2}:\d{2}$/;

export async function updateIdp(form: FormData): Promise<void> {
  const me = await requireUser();
  const id = int(form, 'faculty_id');
  const target = await db.row<{ id: number; department_id: number | null }>(sql`
    SELECT id, department_id FROM users WHERE id = ${id} AND role = 'faculty'`);
  if (!target || (me.id !== id && !canManageDept(me, target.department_id))) return deny();
  const term = await activeTerm();
  const back = me.id === id ? '/timetable/idp#idp-edit' : `/timetable/idp?id=${id}#idp-edit`;
  if (!term) {
    await flash('There is no active term.', 'error');
    redirect(back);
  }
  await ensureIdpTables();

  switch (str(form, 'action')) {
    case 'office': {
      const office = str(form, 'office_name').slice(0, 120);
      await db.exec(sql`INSERT INTO idp_details (faculty_id, term_id, office_name) VALUES (${id}, ${term.id}, ${office})
                        ON CONFLICT (faculty_id, term_id) DO UPDATE SET office_name = EXCLUDED.office_name`);
      await flash('Office name saved.');
      break;
    }
    case 'add_quasi': {
      const day = int(form, 'day');
      const activity = str(form, 'activity');
      const start = str(form, 'start_time').slice(0, 5);
      const end = str(form, 'end_time').slice(0, 5);
      if (!activity || activity.length > 120) {
        await flash('Enter the activity (up to 120 characters).', 'error');
        break;
      }
      if (!DAYS[day] || !TIME.test(start) || !TIME.test(end) || start >= end) {
        await flash('Choose a day and a valid time range.', 'error');
        break;
      }
      const count = Number(await db.val(sql`SELECT COUNT(*) FROM idp_quasi WHERE faculty_id = ${id} AND term_id = ${term.id}`));
      if (count >= MAX_QUASI) {
        await flash(`Not added: at most ${MAX_QUASI} quasi-teaching activities per term.`, 'error');
        break;
      }
      // The activity may not overlap a class or another activity of the same faculty member on that day.
      const clash = await db.row<{ what: string; start_time: string; end_time: string }>(sql`
        SELECT sub.code AS what, s.start_time, s.end_time
        FROM schedules s JOIN offerings o ON o.id = s.offering_id JOIN subjects sub ON sub.id = o.subject_id
        WHERE o.term_id = ${term.id} AND o.faculty_id = ${id} AND s.day = ${day}
          AND s.start_time < ${end} AND s.end_time > ${start}
        UNION ALL
        SELECT q.activity, q.start_time, q.end_time FROM idp_quasi q
        WHERE q.term_id = ${term.id} AND q.faculty_id = ${id} AND q.day = ${day}
          AND q.start_time < ${end} AND q.end_time > ${start}
        LIMIT 1`);
      if (clash) {
        await flash(`Not added: it overlaps ${clash.what} (${formTime(clash.start_time)} – ${formTime(clash.end_time)}) on ${DAYS[day]}.`, 'error');
        break;
      }
      await db.exec(sql`INSERT INTO idp_quasi (faculty_id, term_id, day, activity, start_time, end_time)
                        VALUES (${id}, ${term.id}, ${day}, ${activity}, ${start}, ${end})`);
      await flash('Quasi-teaching activity added.');
      break;
    }
    case 'del_quasi':
      await db.exec(sql`DELETE FROM idp_quasi WHERE id = ${int(form, 'row_id')} AND faculty_id = ${id}`);
      await flash('Quasi-teaching activity removed.');
      break;
  }
  redirect(back);
}
