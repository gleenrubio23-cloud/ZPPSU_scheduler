import type { Metadata } from 'next';
import Shell from '@/components/Shell';
import PrintButton from '@/components/PrintButton';
import FormLetterhead from '@/components/FormLetterhead';
import { ActionButton, Opts } from '@/components/ui';
import { updateIdp } from '@/actions/idp';
import { canManageDept, requireUser } from '@/lib/auth';
import { DAYS } from '@/lib/constants';
import { activeTerm } from '@/lib/conflict';
import { db, sql } from '@/lib/db';
import { formTime, minutes, num, param } from '@/lib/format';
import { MAX_QUASI, officeName, quasiActivities, type QuasiActivity } from '@/lib/idp';
import { printSettings } from '@/lib/printSettings';
import { classListCounts, semesterWords } from '@/lib/students';

export const metadata: Metadata = { title: 'Individual Daily Program' };

const DAY_ABBR: Record<number, string> = { 1: 'MON', 2: 'TUE', 3: 'WED', 4: 'THU', 5: 'FRI', 6: 'SAT' };

type Meeting = {
  offering_id: number; day: number; start_time: string; end_time: string; code: string;
  section_name: string; room_name: string; enrolled: number;
};

export default async function IdpPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const term = await activeTerm();
  const isFaculty = user.role === 'faculty';

  // Faculty print their own IDP; admin and chair may print anyone's, as on the Timetables page.
  const faculty = (await db.pairs(sql`SELECT id, full_name FROM users WHERE role = 'faculty' AND is_active ORDER BY full_name`)) as [number, string][];
  let id = isFaculty ? user.id : Number(param(sp, 'id')) || 0;
  if (!isFaculty && !faculty.some(([k]) => k === id)) id = faculty[0]?.[0] ?? 0;
  const name = isFaculty ? user.full_name : faculty.find(([k]) => k === id)?.[1] ?? '';
  const termId = term?.id ?? 0;

  const [meetings, availability, profile, settings, quasi, office, deptId] = await Promise.all([
    db.rows<Meeting>(sql`
      SELECT o.id AS offering_id, s.day, s.start_time, s.end_time, sub.code, sec.name AS section_name,
             r.name AS room_name, o.enrolled
      FROM schedules s
      JOIN offerings o ON o.id = s.offering_id
      JOIN subjects sub ON sub.id = o.subject_id
      JOIN sections sec ON sec.id = o.section_id
      JOIN rooms r ON r.id = s.room_id
      WHERE o.term_id = ${termId} AND o.faculty_id = ${id}
      ORDER BY s.day, s.start_time`),
    db.rows(sql`SELECT day, start_time, end_time FROM faculty_availability WHERE faculty_id = ${id} ORDER BY day, start_time`),
    db.row<{ degree: string | null; academic_rank: string | null }>(sql`
      SELECT (SELECT d.title FROM faculty_degrees d WHERE d.faculty_id = ${id} AND d.status <> 'rejected'
              ORDER BY CASE d.level WHEN 'doctorate' THEN 3 WHEN 'master' THEN 2 ELSE 1 END DESC,
                       (d.status = 'verified') DESC, d.year_graduated DESC NULLS LAST LIMIT 1) AS degree,
             (SELECT p.academic_rank FROM faculty_profiles p WHERE p.user_id = ${id}) AS academic_rank`),
    printSettings(),
    term ? quasiActivities(id, termId) : Promise.resolve([] as QuasiActivity[]),
    term ? officeName(id, termId) : Promise.resolve(''),
    db.val<number>(sql`SELECT department_id FROM users WHERE id = ${id}`),
  ]);
  // The faculty member edits their own quasi-teaching activities; the admin or their chair may too.
  const canEdit = !!term && id > 0 && (isFaculty || canManageDept(user, deptId));
  // The number of students is the class list when one was entered, otherwise the enrolled count of the offering.
  const listed = await classListCounts([...new Set(meetings.map((m) => m.offering_id))]);
  const students = (m: Meeting) => listed.get(m.offering_id) || m.enrolled;

  const hrs = (m: { start_time: string; end_time: string }) => (minutes(m.end_time) - minutes(m.start_time)) / 60;
  const totalHours = meetings.reduce((t, m) => t + hrs(m), 0);
  const quasiHours = quasi.reduce((t, q) => t + hrs(q), 0);
  const preparations = new Set(meetings.map((m) => m.code)).size;

  // Monday to Friday always; Saturday only when there is a class or official time on it.
  const days = [1, 2, 3, 4, 5, 6].filter((d) => d < 6 || [...meetings, ...availability, ...quasi].some((m) => m.day === 6));
  const byDay = new Map(days.map((d) => [d, meetings.filter((m) => m.day === d)]));
  const quasiByDay = new Map(days.map((d) => [d, quasi.filter((q) => q.day === d)]));
  const daySpan = (d: number) => Math.max(1, byDay.get(d)!.length, quasiByDay.get(d)!.length);
  const bodyRows = days.reduce((n, d) => n + daySpan(d), 0);
  const officialTime = (d: number) => availability.filter((a) => a.day === d)
    .map((a) => `${formTime(a.start_time)} – ${formTime(a.end_time)}`).join(', ');

  let rowIndex = 0;
  const blanks = (n: number) => Array.from({ length: n }, (_, i) => <td key={i} />);

  return (
    <Shell user={user} active={isFaculty ? '/timetable/idp' : '/timetable'}>
      <div className="head no-print">
        <h1>Individual Daily Program</h1>
        <div className="actions">
          <a className="btn ghost" href={`/timetable${isFaculty ? '' : `?view=faculty&id=${id}`}`}>Back to schedule</a>
          <PrintButton />
        </div>
      </div>

      {!isFaculty && (
        <form method="get" className="card no-print">
          <div className="form-row">
            <div><label>Faculty</label><select name="id" defaultValue={String(id)}><Opts items={faculty} /></select></div>
          </div>
          <button type="submit">Show</button>
        </form>
      )}
      <p className="muted no-print">
        Official time comes from the faculty member&apos;s availability in their profile. The number of students is the
        class list when one was entered, otherwise the enrolled count. Quasi-teaching activities and the office name are filled in below the form. Print on long bond paper, landscape.
      </p>

      <div className="paper-wrap">
        <div className="form-sheet idp-sheet">
          <div className="idp-top">
            <FormLetterhead settings={settings} variant="idp" />
            <table className="idp-official">
              <thead><tr><th colSpan={2}>OFFICIAL TIME</th></tr></thead>
              <tbody>
                {[1, 2, 3, 4, 5, 6].map((d) => (
                  <tr key={d}><td className="d">{d === 4 ? 'THUR' : DAY_ABBR[d]}</td><td>{officialTime(d)}</td></tr>
                ))}
              </tbody>
            </table>
          </div>

          <h2 className="idp-title">INDIVIDUAL DAILY PROGRAM<br />(Faculty without Designation)</h2>
          <p className="idp-term"><u>{semesterWords(term?.semester ?? '').replace(/ Semester$/, '')}</u> Semester, A.Y.: <u>{term?.school_year ?? ''}</u></p>

          <table className="idp-info">
            <tbody>
              <tr>
                <th>NAME</th><td>: {name.toUpperCase()}</td>
                <th>EDUCATIONAL QUALIFICATION</th><td>: {(profile?.degree ?? '').toUpperCase()}</td>
              </tr>
              <tr>
                <th>ACADEMIC RANK/DESIGNATION</th><td>: {profile?.academic_rank ?? ''}</td>
                <th>MAJOR ASSIGNMENT</th><td>: Teaching</td>
              </tr>
              <tr>
                <th>NUMBER OF PREPARATIONS</th><td>: {preparations}</td>
                <th>NUMBER OF HOURS IN TEACHING</th><td>: {num(totalHours)}</td>
              </tr>
            </tbody>
          </table>

          <table className="idp-grid">
            <colgroup>
              <col style={{ width: '4.5%' }} />
              <col style={{ width: '15%' }} /><col style={{ width: '6%' }} /><col style={{ width: '9.5%' }} /><col style={{ width: '5%' }} /><col style={{ width: '3.5%' }} />
              <col style={{ width: '9%' }} /><col style={{ width: '6%' }} /><col style={{ width: '5%' }} /><col style={{ width: '4%' }} /><col style={{ width: '3.5%' }} />
              <col style={{ width: '6.5%' }} /><col style={{ width: '5%' }} /><col style={{ width: '4%' }} /><col style={{ width: '3.5%' }} />
              <col style={{ width: '5%' }} />
            </colgroup>
            <thead>
              <tr>
                <th rowSpan={3}>DAY</th>
                <th colSpan={10}>CONTACT HOUR</th>
                <th colSpan={4}>QUASI TEACHING</th>
                <th rowSpan={3}>TOTAL DAILY HOURS</th>
              </tr>
              <tr>
                <th colSpan={5}>ACTUAL TEACHING LOAD</th>
                <th colSpan={5}>OVERLOAD/HONORARIUM</th>
                <th rowSpan={2}>ACTIVITIES</th><th rowSpan={2}>TIME</th><th rowSpan={2}>RM</th><th rowSpan={2}>HRS</th>
              </tr>
              <tr>
                <th>SUBJECT CODE/ COURSE/ YEAR/ SECTION</th><th>NO. OF STUDENTS</th><th>TIME</th><th>RM</th><th>HRS</th>
                <th>SUBJECT CODE/ COURSE/YEAR/ SECTION</th><th>NO. OF STUDENTS</th><th>TIME</th><th>RM</th><th>HRS</th>
              </tr>
            </thead>
            <tbody>
              {days.flatMap((d) => {
                const list = byDay.get(d)!;
                const qList = quasiByDay.get(d)!;
                const span = daySpan(d);
                const dayHours = list.reduce((t, m) => t + hrs(m), 0) + qList.reduce((t, q) => t + hrs(q), 0);
                return Array.from({ length: span }, (_, i) => {
                  const m = list[i];
                  const q = qList[i];
                  const first = rowIndex++ === 0;
                  return (
                    <tr key={`${d}-${i}`}>
                      {i === 0 && <td rowSpan={span} className="c">{DAY_ABBR[d]}</td>}
                      {m ? (
                        <>
                          <td>{m.code}-{m.section_name.toUpperCase()}</td>
                          <td className="c">{students(m)}</td>
                          <td className="c">{formTime(m.start_time)} – {formTime(m.end_time)}</td>
                          <td className="c">{m.room_name}</td>
                          <td className="c">{num(hrs(m))}</td>
                        </>
                      ) : blanks(5)}
                      {blanks(5)}
                      <td>{q?.activity}</td>
                      <td className="c">{q ? `${formTime(q.start_time)} – ${formTime(q.end_time)}` : ''}</td>
                      {first && <td rowSpan={bodyRows} className="office"><span>{office || 'Name of Office'}</span></td>}
                      <td className="c">{q ? num(hrs(q)) : ''}</td>
                      {i === 0 && <td rowSpan={span} className="c">{dayHours ? num(dayHours) : ''}</td>}
                    </tr>
                  );
                });
              })}
              <tr className="total">
                <td colSpan={5} className="r"><b>TOTAL</b></td>
                <td className="c"><b>{num(totalHours)}</b></td>
                <td colSpan={4} className="r"><b>TOTAL</b></td>
                <td />
                <td colSpan={3} className="r"><b>TOTAL</b></td>
                <td className="c"><b>{quasiHours ? num(quasiHours) : ''}</b></td>
                <td className="c"><b>{num(totalHours + quasiHours)}</b></td>
              </tr>
            </tbody>
          </table>

          <div className="idp-signs">
            <div><p>Prepared by:</p><b>{name.toUpperCase()}</b><span>{profile?.academic_rank ?? ''}</span></div>
            <div><p>Concurred by:</p><b>{settings.sign_concurred_name}</b><span>{settings.sign_concurred_title}</span></div>
            <div><p>Recommending approval:</p><b>{settings.sign_recommending_name}</b><span>{settings.sign_recommending_title}</span></div>
            <div><p>Approved:</p><b>{settings.sign_approved_name}</b><span>{settings.sign_approved_title}</span></div>
            <div />
            <div><b>{settings.sign_prepared_name}</b><span>{settings.sign_prepared_title}</span></div>
          </div>
        </div>
      </div>

      {canEdit && (
        <div className="card no-print" id="idp-edit" style={{ marginTop: 16 }}>
          <h2>Quasi-teaching activities</h2>
          <p className="muted">
            Consultation, research, extension, committee work and other activities outside classes. They fill the
            Quasi Teaching columns of the printed IDP and count toward the total daily hours. Up to {MAX_QUASI} per term.
          </p>
          {quasi.length === 0 ? <p className="muted">No activities yet.</p> : (
            <div className="table-wrap">
              <table>
                <thead><tr><th>Day</th><th>Activity</th><th>Time</th><th>Hours</th><th /></tr></thead>
                <tbody>
                  {quasi.map((q) => (
                    <tr key={q.id}>
                      <td>{DAYS[q.day]}</td><td>{q.activity}</td>
                      <td>{formTime(q.start_time)} – {formTime(q.end_time)}</td><td>{num(hrs(q))}</td>
                      <td><ActionButton action={updateIdp} fields={{ faculty_id: id, action: 'del_quasi', row_id: q.id }}
                        label="Remove" className="small danger" confirm={`Remove "${q.activity}"?`} /></td>
                    </tr>
                  ))}
                </tbody>
                <tfoot><tr><th colSpan={3}>Total</th><th>{num(quasiHours)}</th><th /></tr></tfoot>
              </table>
            </div>
          )}
          <form action={updateIdp}>
            <input type="hidden" name="faculty_id" value={id} />
            <input type="hidden" name="action" value="add_quasi" />
            <div className="form-row">
              <div><label>Day</label><select name="day" required defaultValue=""><Opts items={DAYS} placeholder="Choose a day" /></select></div>
              <div><label>Activity</label><input name="activity" required maxLength={120} placeholder="e.g. Consultation" /></div>
              <div><label>Start</label><input type="time" name="start_time" required /></div>
              <div><label>End</label><input type="time" name="end_time" required /></div>
            </div>
            <button type="submit">Add activity</button>
          </form>

          <h2 style={{ marginTop: 20 }}>Name of office</h2>
          <form action={updateIdp}>
            <input type="hidden" name="faculty_id" value={id} />
            <input type="hidden" name="action" value="office" />
            <div className="form-row">
              <div><label>Office where quasi-teaching is done</label>
                <input name="office_name" maxLength={120} defaultValue={office} placeholder="e.g. CICT Faculty Room" /></div>
            </div>
            <button type="submit">Save office</button>
          </form>
        </div>
      )}
    </Shell>
  );
}
