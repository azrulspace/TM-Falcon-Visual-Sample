import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CloudOff, LogOut, Moon, RefreshCw, Sun, Undo2, UserRound } from 'lucide-react';
import { InlineNote } from '@/components/common/InlineNote';
import { SegmentedRadio } from '@/components/common/SegmentedRadio';
import { Button } from '@/components/ui/button';
import { useAppContext } from '@/contexts/AppContext';
import { formatEventDate } from '@/lib/dateTime';
import { applyTheme, currentTheme, type Theme } from '@/lib/theme';
import { useFieldActions } from '../actions';
import { FIELD_MESSAGES, ROLE_LABEL } from '../config';
import { useSession } from '../hooks';
import { FieldCard } from '../parts';
import { FIELD_TEAMS, isSessionRole, landingPathFor } from '../rules';

/**
 * Profile of the field app: who is signed in, the team and site, the way back to Admin while an
 * Admin views the system as Field Team, the offline queue, the theme and log out.
 */
export default function FieldProfile() {
  const navigate = useNavigate();
  const { selectedSite, setAccountLabel } = useAppContext();
  const { actualUser, role, team, impersonating, resetRole, setViewAsRole } = useSession();
  const { online, pending, syncing, syncNow } = useFieldActions();
  const [theme, setTheme] = useState<Theme>(currentTheme);
  const roleLabel = isSessionRole(role) ? ROLE_LABEL[role] : role;
  const facts = [
    { label: 'Nama', value: actualUser?.name ?? roleLabel },
    { label: 'Role aktif', value: roleLabel },
    { label: 'Tim', value: team ?? 'Belum ada tim' },
    { label: 'Site', value: selectedSite },
  ];

  return (
    <div className="space-y-4 animate-in fade-in duration-200">
      <FieldCard title="Akun" icon={<UserRound className="size-4 text-foreground" strokeWidth={1.5} />}>
        <dl className="space-y-3 text-xs">
          {facts.map((fact) => (
            <div key={fact.label} className="flex items-center justify-between gap-3">
              <dt className="text-muted-foreground">{fact.label}</dt>
              <dd className="text-right font-medium text-foreground">{fact.value}</dd>
            </div>
          ))}
        </dl>
        {impersonating && actualUser && role === 'Field' && (
          <div className="mt-4 space-y-1.5">
            <p id="field-team-pick" className="text-xs font-semibold text-foreground">
              Lihat sebagai tim
            </p>
            <SegmentedRadio
              labelledBy="field-team-pick"
              options={FIELD_TEAMS.map((name) => ({ value: name, label: name }))}
              value={team ?? FIELD_TEAMS[0]}
              onChange={(next) => setViewAsRole('Field', next)}
              className="h-11 w-full"
            />
            <p className="text-xs text-muted-foreground">Tugas, jadwal, dan ringkasan di Home mengikuti tim yang dipilih.</p>
          </div>
        )}
        {impersonating && actualUser && (
          <Button
            variant="outline"
            onClick={() => {
              resetRole();
              navigate(landingPathFor(actualUser.role));
            }}
            className="mt-4 h-11 w-full gap-1.5 text-sm"
          >
            <Undo2 className="size-4" strokeWidth={1.5} />
            {FIELD_MESSAGES.backToAdmin}
          </Button>
        )}
      </FieldCard>

      <FieldCard title="Antrean offline" icon={<CloudOff className="size-4 text-foreground" strokeWidth={1.5} />}>
        <p className="mb-3 text-xs text-muted-foreground">{online ? 'Perangkat online.' : FIELD_MESSAGES.offline}</p>
        {pending.length ? (
          <ul className="mb-3 divide-y divide-border overflow-hidden rounded-lg border border-border text-xs">
            {pending.map((item) => (
              <li key={item.id} className="px-3 py-2">
                <p className="font-medium text-foreground">{item.label}</p>
                <p className="text-muted-foreground">
                  Disimpan {formatEventDate(item.queuedAt)}
                  {item.error ? `. ${item.error}` : ''}
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mb-3 text-xs text-foreground">Tidak ada aksi yang menunggu sinkron.</p>
        )}
        <Button variant="outline" disabled={!online || syncing || pending.length === 0} onClick={() => void syncNow()} className="h-11 w-full gap-1.5 text-sm">
          <RefreshCw className={syncing ? 'size-4 animate-spin' : 'size-4'} strokeWidth={1.5} />
          Kirim sekarang
        </Button>
      </FieldCard>

      <FieldCard title="Stok roller tim">
        <InlineNote variant="neutral" compact>
          Belum tersedia: staging belum mencatat stok roller per tim atau per gudang. Jumlah roller dicatat saat Record installation.
        </InlineNote>
      </FieldCard>

      <div className="grid grid-cols-2 gap-3">
        <Button
          variant="outline"
          onClick={() => {
            const next = theme === 'dark' ? 'light' : 'dark';
            applyTheme(next);
            setTheme(next);
          }}
          className="h-11 gap-1.5 text-sm"
        >
          {theme === 'dark' ? <Sun className="size-4" strokeWidth={1.5} /> : <Moon className="size-4" strokeWidth={1.5} />}
          {theme === 'dark' ? 'Tema terang' : 'Tema gelap'}
        </Button>
        <Button
          variant="outline"
          onClick={() => {
            setAccountLabel(null);
            navigate('/signin');
          }}
          className="h-11 gap-1.5 text-sm text-destructive"
        >
          <LogOut className="size-4" strokeWidth={1.5} />
          Log out
        </Button>
      </div>
    </div>
  );
}
