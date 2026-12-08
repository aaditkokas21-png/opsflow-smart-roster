import { Suspense } from 'react';
import { connection } from 'next/server';
import { RosterWorkspace } from '@/components/RosterWorkspace';
import { getCurrentMonthKey } from '@/lib/date-utils';
import { generateMonthlyRoster } from '@/lib/scheduler';
import { getWorkspaceData, saveWorkspaceData } from '@/lib/store';

async function RosterLoader() {
  await connection();
  const monthKey = getCurrentMonthKey();
  const data = await getWorkspaceData();

  if (!data.rosters[monthKey]) {
    data.rosters[monthKey] = generateMonthlyRoster(data, monthKey);
    await saveWorkspaceData(data);
  }

  return <RosterWorkspace initialData={data} initialMonthKey={monthKey} />;
}

export default function HomePage() {
  return (
    <main className="min-h-screen bg-slate-50">
      <Suspense
        fallback={
          <div className="flex min-h-screen items-center justify-center text-sm font-medium text-slate-600">
            Loading OpsFlow Smart Roster...
          </div>
        }
      >
        <RosterLoader />
      </Suspense>
    </main>
  );
}
