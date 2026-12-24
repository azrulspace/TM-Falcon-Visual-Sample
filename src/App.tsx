import { Routes, Route, Navigate, useLocation } from 'react-router-dom';

import { AppProvider, useAppContext } from './contexts/AppContext';
import { UiModeProvider } from './contexts/UiModeContext';
import { OverviewProvider } from './contexts/OverviewContext';
import { EventsProvider } from './contexts/EventsContext';
import { CasesProvider } from './contexts/CasesContext';
import { AssetsProvider } from './contexts/AssetsContext';
import { LiveStreamProvider } from './contexts/LiveStreamContext';

import { AppShell } from './components/AppShell';
import { PreviewFrameModal } from './components/common/PreviewFrameModal';
import { TooltipProvider } from './components/ui/tooltip';

import { AssetsBootstrap } from './features/assets/AssetsBootstrap';
import { assetsPreview } from './features/assets/store';
import { SitesBootstrap } from './features/sites/SitesBootstrap';
import { sitesPreview } from './features/sites/store';
import { PreviewTagBootstrap } from './features/tags/PreviewTagBootstrap';
import { tagsPreview } from './features/tags/store';
import { FieldActionsProvider } from './features/field/actions';
import { movedFieldPath } from './features/field/paths';
import { canOpenAdministration, landingPathFor } from './features/field/rules';
import { FieldShell } from './features/field/shell/FieldShell';
import FieldActivity from './features/field/pages/FieldActivity';
import FieldArea from './features/field/pages/FieldArea';
import FieldCreate from './features/field/pages/FieldCreate';
import FieldEvent from './features/field/pages/FieldEvent';
import FieldFinishedWork from './features/field/pages/FieldFinishedWork';
import FieldHome from './features/field/pages/FieldHome';
import FieldInspect from './features/field/pages/FieldInspect';
import FieldInspectionRequest from './features/field/pages/FieldInspectionRequest';
import FieldMap from './features/field/pages/FieldMap';
import FieldNewEvent from './features/field/pages/FieldNewEvent';
import FieldNewInspection from './features/field/pages/FieldNewInspection';
import FieldNewObservation from './features/field/pages/FieldNewObservation';
import FieldNewRequest from './features/field/pages/FieldNewRequest';
import FieldProfile from './features/field/pages/FieldProfile';
import FieldRecordInstallation from './features/field/pages/FieldRecordInstallation';
import FieldRequestDetail from './features/field/pages/FieldRequestDetail';
import FieldSpan from './features/field/pages/FieldSpan';
import FieldTask from './features/field/pages/FieldTask';
import FieldTasks from './features/field/pages/FieldTasks';
import { AccessDenied } from './components/common/AccessDenied';
import { getRoleFromAccountLabel } from './lib/permissions';

// Pages, one per route
import AssetFormPage from './pages/AssetFormPage';
import AssetMaps from './pages/AssetMaps';
import AssetRecordPage from './pages/AssetRecordPage';
import AssetRegister from './pages/AssetRegister';
import CableRecordPage from './pages/CableRecordPage';
import CableRegister from './pages/CableRegister';
import CableSpans from './pages/CableSpans';
import CaseDetail from './pages/CaseDetail';
import Cases from './pages/Cases';
import CategoryRegister from './pages/CategoryRegister';
import CreateDevice from './pages/CreateDevice';
import CreateEvent from './pages/CreateEvent';
import DeviceDetail from './pages/DeviceDetail';
import EventDetail from './pages/EventDetail';
import Events from './pages/Events';
import FeatureStateRegister from './pages/FeatureStateRegister';
import ImportRecordPage from './pages/ImportRecordPage';
import ImportRegister from './pages/ImportRegister';
import Inventory from './pages/Inventory';
import { LiveViewPage, LiveViewRedirect } from './pages/LiveViewPage';
import Overview from './pages/Overview';
import PlannedPage from './pages/PlannedPage';
import PoleDetail from './pages/PoleDetail';
import Poles from './pages/Poles';
import Predictive from './pages/Predictive';
import ProtectionFormPage from './pages/ProtectionFormPage';
import ProtectionRegister from './pages/ProtectionRegister';
import RecordInstallationPage from './pages/RecordInstallationPage';
import InstallationImpactPage from './pages/InstallationImpactPage';
import RequestRecordPage from './pages/RequestRecordPage';
import Risk from './pages/Risk';
import RollerRecordPage from './pages/RollerRecordPage';
import SignIn from './pages/SignIn';
import SignUp from './pages/SignUp';
import SiteEdit from './pages/SiteEdit';
import SiteNew from './pages/SiteNew';
import Sites from './pages/Sites';
import TagManagement from './pages/TagManagement';
import ThreatPage from './pages/ThreatPage';
import VendorDiscovery from './pages/VendorDiscovery';

/**
 * Web pages. The Field role has the field app only and lands there. `admin` pages (Administration
 * and Settings) are closed to Operator.
 */
const ProtectedRoute = ({ children, admin = false }: { children: React.ReactNode; admin?: boolean }) => {
  const { accountLabel } = useAppContext();
  const location = useLocation();
  if (!accountLabel) return <Navigate to="/signin" state={{ from: location }} replace />;
  const role = getRoleFromAccountLabel(accountLabel);
  if (role === 'Field') return <Navigate to={landingPathFor(role)} replace />;
  if (admin && !canOpenAdministration(role)) {
    return (
      <AppShell>
        <AccessDenied pageTitle="Administration" message="Operator does not have access to Administration and Settings." />
      </AppShell>
    );
  }
  return <AppShell>{children}</AppShell>;
};

/** Field app pages: only for the Field role, or an Admin viewing the system as Field. */
const FieldRoute = ({ children }: { children: React.ReactNode }) => {
  const { accountLabel } = useAppContext();
  const location = useLocation();
  if (!accountLabel) return <Navigate to="/signin" state={{ from: location }} replace />;
  const role = getRoleFromAccountLabel(accountLabel);
  if (role !== 'Field') return <Navigate to={landingPathFor(role)} replace />;
  return (
    <FieldActionsProvider>
      <FieldShell>{children}</FieldShell>
    </FieldActionsProvider>
  );
};

/** Old address kept working: moves to the new page with the same query. */
const MovedRoute = ({ to }: { to: string }) => {
  const location = useLocation();
  return <Navigate to={{ pathname: to, search: location.search }} replace />;
};

/** An address of the earlier field app: opens the same work in the new structure, or Home. */
const MovedFieldRoute = () => {
  const location = useLocation();
  return <Navigate to={movedFieldPath(location.pathname, location.search) ?? '/field'} replace />;
};

const DefaultRedirect = () => {
  const { accountLabel } = useAppContext();
  return <Navigate to={accountLabel ? landingPathFor(getRoleFromAccountLabel(accountLabel)) : '/signin'} replace />;
};

export default function App() {
  return (
    <AppProvider>
      <UiModeProvider>
        <OverviewProvider>
          <EventsProvider>
            <CasesProvider>
              <AssetsProvider>
                {tagsPreview && <PreviewTagBootstrap />}
                {sitesPreview && <SitesBootstrap />}
                {assetsPreview && <AssetsBootstrap />}
                <LiveStreamProvider>
                  <TooltipProvider>
                    <Routes>
                      {/* Sign in */}
                      <Route path="/" element={<DefaultRedirect />} />
                      <Route path="/signin" element={<SignIn />} />
                      <Route path="/signup" element={<SignUp />} />

                      {/* Overview */}
                      <Route path="/overview" element={<ProtectedRoute><Overview /></ProtectedRoute>} />

                      {/* Threats */}
                      <Route path="/threats" element={<Navigate to="/overview" replace />} />
                      <Route path="/threats/:threatId" element={<ProtectedRoute><ThreatPage /></ProtectedRoute>} />
                      <Route path="/threats/:threatId/:section" element={<ProtectedRoute><ThreatPage /></ProtectedRoute>} />
                      <Route path="/threats/animal/protection/effectiveness/:rollerCode" element={<ProtectedRoute><InstallationImpactPage /></ProtectedRoute>} />
                      <Route path="/threats/animal/protection/requests/:requestId" element={<ProtectedRoute><RequestRecordPage /></ProtectedRoute>} />
                      <Route path="/threats/animal/protection/requests/:requestId/record" element={<ProtectedRoute><RecordInstallationPage /></ProtectedRoute>} />
                      {/* Before the pages moved. The shorter old addresses reach ThreatPage below, which sends them on. */}
                      <Route path="/threats/:threatId/:section/:page/:reference/record" element={<ProtectedRoute><ThreatPage /></ProtectedRoute>} />
                      <Route path="/threats/:threatId/:section/:page/:reference" element={<ProtectedRoute><ThreatPage /></ProtectedRoute>} />
                      <Route path="/threats/:threatId/:section/:page" element={<ProtectedRoute><ThreatPage /></ProtectedRoute>} />

                      {/* Events and cases */}
                      <Route path="/events" element={<ProtectedRoute><Events /></ProtectedRoute>} />
                      <Route path="/events/new" element={<ProtectedRoute><CreateEvent /></ProtectedRoute>} />
                      <Route path="/events/:id" element={<ProtectedRoute><EventDetail /></ProtectedRoute>} />
                      <Route path="/cases" element={<ProtectedRoute><Cases /></ProtectedRoute>} />
                      <Route path="/cases/:id" element={<ProtectedRoute><CaseDetail /></ProtectedRoute>} />
                      <Route path="/planned/cases" element={<Navigate to="/cases" replace />} />

                      {/* Risk and predictions */}
                      <Route path="/risk" element={<ProtectedRoute><Risk /></ProtectedRoute>} />
                      <Route path="/predictive" element={<ProtectedRoute><Predictive /></ProtectedRoute>} />
                      <Route path="/predictive/:threatId" element={<ProtectedRoute><Predictive /></ProtectedRoute>} />
                      <Route path="/reports/*" element={<Navigate to="/predictive" replace />} />
                      <Route path="/planned/reports/*" element={<Navigate to="/predictive" replace />} />

                      {/* Assets, cables and devices */}
                      <Route path="/assets" element={<ProtectedRoute><AssetRegister /></ProtectedRoute>} />
                      <Route path="/assets/new" element={<ProtectedRoute><AssetFormPage /></ProtectedRoute>} />
                      <Route path="/assets/:id" element={<ProtectedRoute><AssetRecordPage /></ProtectedRoute>} />
                      <Route path="/assets/:id/edit" element={<ProtectedRoute><AssetFormPage /></ProtectedRoute>} />
                      <Route path="/cables" element={<ProtectedRoute><CableRegister /></ProtectedRoute>} />
                      <Route path="/cables/:id" element={<ProtectedRoute><CableRecordPage /></ProtectedRoute>} />
                      <Route path="/assets/rollers" element={<ProtectedRoute><ProtectionRegister /></ProtectedRoute>} />
                      <Route path="/assets/rollers/new" element={<ProtectedRoute><ProtectionFormPage /></ProtectedRoute>} />
                      <Route path="/assets/rollers/:id" element={<ProtectedRoute><RollerRecordPage /></ProtectedRoute>} />
                      <Route path="/assets/rollers/:id/edit" element={<ProtectedRoute><ProtectionFormPage /></ProtectedRoute>} />
                      <Route path="/assets/categories" element={<ProtectedRoute><CategoryRegister /></ProtectedRoute>} />
                      <Route path="/assets/feature_states" element={<ProtectedRoute><FeatureStateRegister /></ProtectedRoute>} />
                      <Route path="/assets/import" element={<ProtectedRoute admin><ImportRegister /></ProtectedRoute>} />
                      <Route path="/assets/import/:id" element={<ProtectedRoute admin><ImportRecordPage /></ProtectedRoute>} />
                      <Route path="/assets/poles" element={<ProtectedRoute><Poles /></ProtectedRoute>} />
                      <Route path="/assets/poles/:id" element={<ProtectedRoute><PoleDetail /></ProtectedRoute>} />
                      <Route path="/assets/maps" element={<ProtectedRoute><AssetMaps /></ProtectedRoute>} />
                      <Route path="/assets/cable-spans" element={<ProtectedRoute><CableSpans /></ProtectedRoute>} />
                      <Route path="/assets/inventory" element={<ProtectedRoute><Inventory /></ProtectedRoute>} />
                      <Route path="/assets/devices" element={<ProtectedRoute><Inventory /></ProtectedRoute>} />
                      <Route path="/assets/inventory/vendor-discovery" element={<ProtectedRoute><VendorDiscovery /></ProtectedRoute>} />
                      <Route path="/assets/inventory/devices/new" element={<ProtectedRoute><CreateDevice /></ProtectedRoute>} />
                      <Route path="/assets/inventory/devices/:id" element={<ProtectedRoute><DeviceDetail /></ProtectedRoute>} />
                      <Route path="/assets/inventory/devices/:id/edit" element={<ProtectedRoute><CreateDevice /></ProtectedRoute>} />

                      {/* Live view */}
                      <Route path="/live" element={<ProtectedRoute><LiveViewRedirect /></ProtectedRoute>} />
                      <Route path="/live/single" element={<ProtectedRoute><LiveViewRedirect /></ProtectedRoute>} />
                      <Route path="/live/single/:deviceId" element={<ProtectedRoute><LiveViewPage mode="single" /></ProtectedRoute>} />
                      <Route path="/live/monitor" element={<ProtectedRoute><LiveViewRedirect /></ProtectedRoute>} />
                      <Route path="/live/monitor/:groupId" element={<ProtectedRoute><LiveViewPage mode="monitor" /></ProtectedRoute>} />
                      <Route path="/live/:deviceId" element={<ProtectedRoute><LiveViewPage /></ProtectedRoute>} />
                      <Route path="/planned/live" element={<Navigate to="/live" replace />} />
                      <Route path="/planned/live/*" element={<Navigate to="/live" replace />} />

                      {/* Settings */}
                      <Route path="/settings" element={<Navigate to="/settings/sites" replace />} />
                      <Route path="/settings/sites" element={<ProtectedRoute admin><Sites /></ProtectedRoute>} />
                      <Route path="/settings/sites/new" element={<ProtectedRoute admin><SiteNew /></ProtectedRoute>} />
                      <Route path="/settings/sites/:id/edit" element={<ProtectedRoute admin><SiteEdit /></ProtectedRoute>} />
                      <Route path="/settings/tags" element={<ProtectedRoute admin><TagManagement /></ProtectedRoute>} />
                      <Route path="/administration/sites" element={<MovedRoute to="/settings/sites" />} />
                      <Route path="/administration/tags" element={<MovedRoute to="/settings/tags" />} />

                      {/* Planned pages */}
                      {/* Field Team mode: the mobile field app */}
                      <Route path="/field" element={<FieldRoute><FieldHome /></FieldRoute>} />
                      <Route path="/field/tasks" element={<FieldRoute><FieldTasks /></FieldRoute>} />
                      <Route path="/field/tasks/:taskId" element={<FieldRoute><FieldTask /></FieldRoute>} />
                      <Route path="/field/tasks/:taskId/install" element={<FieldRoute><FieldRecordInstallation /></FieldRoute>} />
                      <Route path="/field/tasks/:taskId/inspect" element={<FieldRoute><FieldInspect /></FieldRoute>} />
                      <Route path="/field/map" element={<FieldRoute><FieldMap /></FieldRoute>} />
                      <Route path="/field/activity" element={<FieldRoute><FieldActivity /></FieldRoute>} />
                      <Route path="/field/create" element={<FieldRoute><FieldCreate /></FieldRoute>} />
                      <Route path="/field/create/event" element={<FieldRoute><FieldNewEvent /></FieldRoute>} />
                      <Route path="/field/create/roller" element={<FieldRoute><FieldNewRequest /></FieldRoute>} />
                      <Route path="/field/create/inspection" element={<FieldRoute><FieldNewInspection /></FieldRoute>} />
                      <Route path="/field/create/observation" element={<FieldRoute><FieldNewObservation /></FieldRoute>} />
                      <Route path="/field/create/work" element={<FieldRoute><FieldFinishedWork /></FieldRoute>} />
                      <Route path="/field/areas/:street" element={<FieldRoute><FieldArea /></FieldRoute>} />
                      <Route path="/field/events/:eventId" element={<FieldRoute><FieldEvent /></FieldRoute>} />
                      <Route path="/field/requests/:requestId" element={<FieldRoute><FieldRequestDetail /></FieldRoute>} />
                      <Route path="/field/inspections/:inspectionId" element={<FieldRoute><FieldInspectionRequest /></FieldRoute>} />
                      <Route path="/field/spans/:cableId" element={<FieldRoute><FieldSpan /></FieldRoute>} />
                      <Route path="/field/profile" element={<FieldRoute><FieldProfile /></FieldRoute>} />
                      <Route path="/field/requests/new" element={<MovedFieldRoute />} />
                      <Route path="/field/*" element={<MovedFieldRoute />} />

                      <Route path="*" element={<ProtectedRoute><PlannedPage /></ProtectedRoute>} />
                    </Routes>
                    <PreviewFrameModal />
                  </TooltipProvider>
                </LiveStreamProvider>
              </AssetsProvider>
            </CasesProvider>
          </EventsProvider>
        </OverviewProvider>
      </UiModeProvider>
    </AppProvider>
  );
}
