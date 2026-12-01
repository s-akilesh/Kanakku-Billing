import { useEffect } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AppShell } from './layout/AppShell';
import { Home } from './pages/Home';
import { EntryForm, EntryView, EntriesPage } from './pages/Entries';
import { PeoplePage, PersonForm, PersonPage } from './pages/People';
import { DuesPage } from './pages/Dues';
import { LoadForm, LoadsPage, LoadView } from './pages/Loads';
import { BillForm, BillsPage, BillView } from './pages/Bills';
import { SettingsPage } from './pages/Settings';
import { PurchaseForm, PurchasesPage, PurchaseView } from './pages/Purchases';
import { LoanForm, LoansPage, LoanView } from './pages/Loans';
import { BooksPage } from './pages/Books';
import { ReportsPage } from './pages/Reports';
import { RatesPage } from './pages/Rates';
import { ActivityPage, UsersPage } from './pages/Users';
import { TemplateEditor, TemplatesPage } from './pages/Templates';

function ScrollTop() {
  const { pathname } = useLocation();
  // Braces matter: newer browsers return a Promise from scrollTo, which React would treat as a cleanup.
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  return null;
}

export function App() {
  return (
    <AppShell>
      <ScrollTop />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/new/:type" element={<EntryForm />} />
        <Route path="/entries" element={<EntriesPage />} />
        <Route path="/entries/:id" element={<EntryView />} />
        <Route path="/entries/:id/edit" element={<EntryForm />} />
        <Route path="/people" element={<PeoplePage />} />
        <Route path="/people/new" element={<PersonForm />} />
        <Route path="/people/:id" element={<PersonPage />} />
        <Route path="/people/:id/edit" element={<PersonForm />} />
        <Route path="/dues" element={<DuesPage />} />
        <Route path="/loads" element={<LoadsPage />} />
        <Route path="/loads/new" element={<LoadForm />} />
        <Route path="/loads/:id" element={<LoadView />} />
        <Route path="/loads/:id/edit" element={<LoadForm />} />
        <Route path="/bills" element={<BillsPage />} />
        <Route path="/bills/new" element={<BillForm />} />
        <Route path="/bills/:id" element={<BillView />} />
        <Route path="/bills/:id/edit" element={<BillForm />} />
        <Route path="/purchases" element={<PurchasesPage />} />
        <Route path="/purchases/new" element={<PurchaseForm />} />
        <Route path="/purchases/:id" element={<PurchaseView />} />
        <Route path="/purchases/:id/edit" element={<PurchaseForm />} />
        <Route path="/loans" element={<LoansPage />} />
        <Route path="/loans/new" element={<LoanForm />} />
        <Route path="/loans/:id" element={<LoanView />} />
        <Route path="/loans/:id/edit" element={<LoanForm />} />
        <Route path="/books" element={<BooksPage />} />
        <Route path="/reports" element={<ReportsPage />} />
        <Route path="/rates" element={<RatesPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="/users" element={<UsersPage />} />
        <Route path="/templates" element={<TemplatesPage />} />
        <Route path="/templates/:id" element={<TemplateEditor />} />
        <Route path="/activity" element={<ActivityPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AppShell>
  );
}
