import { AssetsBootstrap } from './features/assets/AssetsBootstrap';
import { assetsPreview } from './features/assets/store';
import AssetFormPage from './pages/AssetFormPage';
import AssetRecordPage from './pages/AssetRecordPage';
import AssetRegister from './pages/AssetRegister';
import CableRecordPage from './pages/CableRecordPage';
import CableRegister from './pages/CableRegister';
import ProtectionFormPage from './pages/ProtectionFormPage';
import ProtectionRegister from './pages/ProtectionRegister';
import CategoryRegister from './pages/CategoryRegister';
import FeatureStateRegister from './pages/FeatureStateRegister';
import ImportRecordPage from './pages/ImportRecordPage';
import ImportRegister from './pages/ImportRegister';
import RollerRecordPage from './pages/RollerRecordPage';
import RequestRecordPage from './pages/RequestRecordPage';
import RecordInstallationPage from './pages/RecordInstallationPage';
import Sites from './pages/Sites';
import SiteNew from './pages/SiteNew';
import SiteEdit from './pages/SiteEdit';
import { SitesBootstrap } from './features/sites/SitesBootstrap';
import { sitesPreview } from './features/sites/store';
import { PreviewTagBootstrap } from './features/tags/PreviewTagBootstrap';
import { tagsPreview } from './features/tags/store';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AppProvider, useAppContext } from './contexts/AppContext';
import { UiModeProvider } from './contexts/UiModeContext';
import { OverviewProvider } from './contexts/OverviewContext';
import { EventsProvider } from './contexts/EventsContext';
import { CasesProvider } from './contexts/CasesContext';
import { AssetsProvider } from './contexts/AssetsContext';
import { AppShell } from './components/AppShell';
import { TooltipProvider } from './components/ui/tooltip';
import { PreviewFrameModal } from './components/common/PreviewFrameModal';
import SignIn from './pages/SignIn';
import SignUp from './pages/SignUp';
import Overview from './pages/Overview';
import Events from './pages/Events';
import ThreatPage from './pages/ThreatPage';
import CreateEvent from './pages/CreateEvent';
import EventDetail from './pages/EventDetail';
import Risk from './pages/Risk';
import Poles from './pages/Poles';
import TagManagement from './pages/TagManagement';
import PoleDetail from './pages/PoleDetail';
import AssetMaps from './pages/AssetMaps';
import CableSpans from './pages/CableSpans';
import Inventory from './pages/Inventory';
import VendorDiscovery from './pages/VendorDiscovery';
import CreateDevice from './pages/CreateDevice';
import DeviceDetail from './pages/DeviceDetail';
import PlannedPage from './pages/PlannedPage';
import Cases from './pages/Cases';
import CaseDetail from './pages/CaseDetail';
import Predictive from './pages/Predictive';
import { LiveViewPage, LiveViewRedirect } from './pages/LiveViewPage';
import { LiveStreamProvider } from './contexts/LiveStreamContext';

const ProtectedRoute = ({ children }: { children: React.ReactNode }) => {
  const { accountLabel } = useAppContext();
  const location = useLocation();
  if (!accountLabel) return <Navigate to="/signin" state={{ from: location }} replace />;
  return <AppShell>{children}</AppShell>;
};

/** Old address kept working: moves to the new page with the same query. */
const MovedRoute = ({ to }: { to: string }) => {
  const location = useLocation();
  return <Navigate to={{ pathname: to, search: location.search }} replace />;
};

const DefaultRedirect = () => {
  const { accountLabel } = useAppContext();
  return <Navigate to={accountLabel ? "/overview" : "/signin"} replace />;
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
                      <Route path="/" element={<DefaultRedirect />} />
                      <Route path="/signin" element={<SignIn />} />
                      <Route path="/signup" element={<SignUp />} />
                      
                      <Route path="/overview" element={<ProtectedRoute><Overview /></ProtectedRoute>} />
                      <Route path="/threats" element={<Navigate to="/overview" replace />} />
                      <Route path="/threats/:threatId" element={<ProtectedRoute><ThreatPage /></ProtectedRoute>} />
                      <Route path="/threats/:threatId/:section" element={<ProtectedRoute><ThreatPage /></ProtectedRoute>} />
                      <Route path="/threats/animal/preventive/requests/:requestId" element={<ProtectedRoute><RequestRecordPage /></ProtectedRoute>} />
                      <Route path="/threats/animal/preventive/requests/:requestId/record" element={<ProtectedRoute><RecordInstallationPage /></ProtectedRoute>} />
                      <Route path="/threats/:threatId/:section/:page/:reference" element={<ProtectedRoute><ThreatPage /></ProtectedRoute>} />
                      <Route path="/threats/:threatId/:section/:page" element={<ProtectedRoute><ThreatPage /></ProtectedRoute>} />
                      <Route path="/events" element={<ProtectedRoute><Events /></ProtectedRoute>} />
                      <Route path="/events/new" element={<ProtectedRoute><CreateEvent /></ProtectedRoute>} />
                      <Route path="/events/:id" element={<ProtectedRoute><EventDetail /></ProtectedRoute>} />
                      <Route path="/cases" element={<ProtectedRoute><Cases /></ProtectedRoute>} />
                      <Route path="/cases/:id" element={<ProtectedRoute><CaseDetail /></ProtectedRoute>} />
                      <Route path="/planned/cases" element={<Navigate to="/cases" replace />} />
                      <Route path="/settings" element={<Navigate to="/settings/sites" replace />} />
                      <Route path="/settings/sites" element={<ProtectedRoute><Sites /></ProtectedRoute>} />
                      <Route path="/settings/sites/new" element={<ProtectedRoute><SiteNew /></ProtectedRoute>} />
                      <Route path="/settings/sites/:id/edit" element={<ProtectedRoute><SiteEdit /></ProtectedRoute>} />
                      <Route path="/settings/tags" element={<ProtectedRoute><TagManagement /></ProtectedRoute>} />
                      <Route path="/administration/sites" element={<MovedRoute to="/settings/sites" />} />
                      <Route path="/administration/tags" element={<MovedRoute to="/settings/tags" />} />
                      <Route path="/risk" element={<ProtectedRoute><Risk /></ProtectedRoute>} />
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
                      <Route path="/assets/import" element={<ProtectedRoute><ImportRegister /></ProtectedRoute>} />
                      <Route path="/assets/import/:id" element={<ProtectedRoute><ImportRecordPage /></ProtectedRoute>} />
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
                      
                      <Route path="/live" element={<ProtectedRoute><LiveViewRedirect /></ProtectedRoute>} />
                      <Route path="/live/single" element={<ProtectedRoute><LiveViewRedirect /></ProtectedRoute>} />
                      <Route path="/live/single/:deviceId" element={<ProtectedRoute><LiveViewPage mode="single" /></ProtectedRoute>} />
                      <Route path="/live/monitor" element={<ProtectedRoute><LiveViewRedirect /></ProtectedRoute>} />
                      <Route path="/live/monitor/:groupId" element={<ProtectedRoute><LiveViewPage mode="monitor" /></ProtectedRoute>} />
                      <Route path="/live/:deviceId" element={<ProtectedRoute><LiveViewPage /></ProtectedRoute>} />
                      <Route path="/planned/live" element={<Navigate to="/live" replace />} />
                      <Route path="/planned/live/*" element={<Navigate to="/live" replace />} />

                      <Route path="/predictive" element={<ProtectedRoute><Predictive /></ProtectedRoute>} />
                      <Route path="/predictive/:threatId" element={<ProtectedRoute><Predictive /></ProtectedRoute>} />
                      <Route path="/reports/*" element={<Navigate to="/predictive" replace />} />
                      <Route path="/planned/reports/*" element={<Navigate to="/predictive" replace />} />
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
