import { SettingsStatusDot } from './SettingsStatusDot';
import './adminSettings.css';
import React, { useState, useEffect, useMemo } from 'react';
import {
    Settings,
    Plus,
    Trash2,
    Edit2,
    Store,
    Users,
    MessageCircle,
    Save,
    X,
    Search,
    ChevronRight,
    CheckCircle2,
    Lock,
    Zap,
    Briefcase,
    Activity,
    ShoppingCart,
    FileText,
    Wallet,
    BookOpen,
    AlertTriangle,
    Power,
    Wrench,
    Building2,
    UserCheck,
    SlidersHorizontal,
    RadioTower,
    RotateCcw,
    Hash,
    KeyRound,
    MapPinned,
    LayoutGrid,
    UploadCloud,
    Image as ImageIcon,
    PieChart,
    Settings2,
    Truck,
    Package,
    Trophy,
    Crown,
    CheckSquare,
    Receipt,
    LayoutGrid as LayoutGridIcon,
    Calendar,
    CalendarCheck,
    LayoutDashboard,
    Layers,
    Shield,
    ArrowRightLeft
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { Branch, BranchClassification, Pharmacist, FeaturePermission, MaintenanceSettings, Role, RolePermission, BranchDeliveryProfile, BranchDeliveryProfileInput } from '../../types';
import Swal from 'sweetalert2';
import { AccessControlSection } from './AccessControlSection';
import { AccessFeatureId, getEnabledAccessFeatures } from '../../lib/moduleRegistry';
import { getSystemSettingsErrorMessage, type SystemBrandingAssetSlot } from '../../services/systemSettingsService';
import { BranchLoginApprovalsSection } from './BranchLoginApprovalsSection';
import { DeliveryZonesSection } from './DeliveryZonesSection';
import { ModuleDisplaySettingsSection } from './ModuleDisplaySettingsSection';
import { RegisteredCrsSection } from './RegisteredCrsSection';
import { ContractTypesSection } from './ContractTypesSection';
import { SharedContractTemplates } from './SharedContractTemplates';
import { OperationalRenewalsSettingsSection } from './OperationalRenewalsSettingsSection';
import { OperationalAreasZonesSection } from './OperationalAreasZonesSection';
import { BranchStaffAllocationSection } from './BranchStaffAllocationSection';
import { branchDeliveryProfileService } from '../../services/branchDeliveryProfileService';
import { controlCenterService } from '../control-center/services/controlCenterService';
import { VehicleManager } from '../operational-expenses/VehicleManager';
import { DeliverySettings } from '../delivery/DeliverySettings';
import { ProductManagementSection, BackToModulesButton } from '../shared';
import { clientConfig } from '../../config/clientConfig';
import { Clock } from 'lucide-react';

const FEATURE_ICON_MAP: Record<AccessFeatureId, React.ElementType> = {
    command_center: LayoutDashboard,
    lost_sales: Activity,
    shortages: ShoppingCart,
    spin_win: Zap,
    hr_requests: FileText,
    hr_directory: UserCheck,
    driver_payroll: Wallet,
    workforce: Users,
    cash_flow: Wallet,
    cash_tracker: Briefcase,
    corporate_codex: BookOpen,
    quality_feedback: MessageCircle,
    feedback_admin: PieChart,
    employee_contributions: Activity,
    workflow_todo: CheckSquare,
    delivery: ShoppingCart,
    benefit_pay_ledger: Receipt,
    products: Store,
    block_analyzer: SlidersHorizontal,
    operational_expenses: Wallet,
    operational_renewals: AlertTriangle,
    owner_dashboard: Crown,
    duty_scheduler: Calendar,
    leave_management: CalendarCheck,
    settings: Settings
};

const FEATURES = getEnabledAccessFeatures().map(feature => ({
    ...feature,
    icon: FEATURE_ICON_MAP[feature.id as AccessFeatureId] || Lock
}));

const DEFAULT_HUB_LOGO_URL = '/tabarak-logo.svg';
const DEFAULT_PHARMACY_LOGO_URL = clientConfig.logoUrl;
const DEFAULT_LOADING_SPINNER_URL = '/spinner.svg';

type SettingsTab = 'registered-crs' | 'operational-hierarchy' | 'branches' | 'staff-assignments' | 'contract-types' | 'module-layout' | 'products' | 'delivery-zones' | 'delivery-settings' | 'vehicles' | 'operational-alerts' | 'pharmacists' | 'access-control' | 'login-approvals' | 'system';
type SettingsMode = 'combined' | 'system' | 'access';
type BrandingLogoSettingKey = 'pharmacyLogoUrl' | 'hubLogoUrl' | 'browserIconUrl' | 'loadingSpinnerUrl' | 'footerLogoUrl';

const BRANDING_ASSET_FIELD_BY_SLOT: Record<SystemBrandingAssetSlot, BrandingLogoSettingKey> = {
    pharmacy: 'pharmacyLogoUrl',
    hub: 'hubLogoUrl',
    'browser-icon': 'browserIconUrl',
    spinner: 'loadingSpinnerUrl',
    footer: 'footerLogoUrl'
};

const SETTINGS_MODE_TABS: Record<SettingsMode, SettingsTab[]> = {
    combined: ['registered-crs', 'operational-hierarchy', 'branches', 'staff-assignments', 'contract-types', 'module-layout', 'products', 'delivery-zones', 'delivery-settings', 'vehicles', 'operational-alerts', 'pharmacists', 'access-control', 'login-approvals', 'system'],
    system: ['system', 'registered-crs', 'operational-hierarchy', 'branches', 'staff-assignments', 'contract-types', 'module-layout', 'products', 'delivery-zones', 'delivery-settings', 'vehicles', 'operational-alerts'],
    access: ['access-control', 'staff-assignments', 'contract-types', 'pharmacists', 'login-approvals']
};

const SETTINGS_MODE_META: Record<SettingsMode, {
    title: string;
    eyebrow: string;
    description: string;
    icon: React.ElementType;
}> = {
    combined: {
        title: 'Admin Control',
        eyebrow: 'Control center',
        description: 'Manage system setup, product catalogue, staff access, login roles, module layout, fleet registration, and delivery settings.',
        icon: Settings
    },
    system: {
        title: 'System Settings',
        eyebrow: 'System control',
        description: 'Control maintenance mode, branding, product catalogue, module layout, delivery zones, fleet registration, and branch operating records.',
        icon: Settings
    },
    access: {
        title: 'Access Control',
        eyebrow: 'Identity control',
        description: 'Manage people, users, role defaults, branch permissions, and trusted login approvals.',
        icon: Lock
    }
};

const getVisibleTabsForMode = (
    mode: SettingsMode,
    canManageSettings: boolean,
    canManageDeliveryZones: boolean,
    canApproveLoginRequests: boolean
) => SETTINGS_MODE_TABS[mode].filter(tab =>
    canManageSettings || (tab === 'delivery-zones' && canManageDeliveryZones) || (tab === 'login-approvals' && canApproveLoginRequests)
);

const TAB_META: Record<SettingsTab, {
    label: string;
    description: string;
    icon: React.ElementType;
}> = {
    'registered-crs': {
        label: 'Registered CRs',
        description: 'Main corporate CR & sub-CR branch assignments',
        icon: Building2
    },
    'operational-hierarchy': {
        label: 'Areas, Zones & Shifts',
        description: 'Area 1 & 2 supervisors, operational zones & duty shift tables',
        icon: Layers
    },
    branches: {
        label: 'Branches',
        description: 'Operational pharmacy branches only',
        icon: Building2
    },
    'staff-assignments': {
        label: 'Staff Allocation',
        description: 'Dynamic staff assignment: Pharmacists, Drivers & Workers per branch',
        icon: Users
    },
    'contract-types': {
        label: 'Contract Types & Hours',
        description: '8 Hrs, 10 Hrs, and 12 Hrs shift contract templates',
        icon: Clock
    },
    'module-layout': {
        label: 'Module Layout',
        description: 'Order launcher cards and module badges',
        icon: LayoutGrid
    },
    products: {
        label: 'Product Catalogue',
        description: 'Global product catalog, pricing, BHD VAT management & bulk Excel imports',
        icon: Package
    },
    'delivery-zones': {
        label: 'Delivery Zones',
        description: 'Branch origin blocks, service rings, and delivery radius settings',
        icon: MapPinned
    },
    'delivery-settings': {
        label: 'Delivery Settings',
        description: 'Payment options, driver targets, and delivery operational parameters',
        icon: ShoppingCart
    },
    vehicles: {
        label: 'Vehicle Fleet',
        description: 'Register company & flexi vehicles, track odometers and expiry dates',
        icon: Truck
    },
    'operational-alerts': {
        label: 'Alerts & Renewals',
        description: 'Configure dynamic alert thresholds, reminder intervals, and compliance categories',
        icon: AlertTriangle
    },
    pharmacists: {
        label: 'People',
        description: 'Specialist profiles and branch assignments',
        icon: UserCheck
    },
    'access-control': {
        label: 'Users & Roles',
        description: 'Login roles, supervisor scopes, and role defaults',
        icon: Lock
    },
    'login-approvals': {
        label: 'Login Approvals',
        description: 'Approve or reject pending branch sign-ins',
        icon: KeyRound
    },
    system: {
        label: 'System Domain',
        description: 'Domain maintenance and public status',
        icon: RadioTower
    }
};

type Pillar = {
    id: string;
    title: string;
    description: string;
    tabs: SettingsTab[];
};

const PILLARS: Pillar[] = [
    {
        id: 'infrastructure',
        title: 'Operational Infrastructure',
        description: 'Registered CRs, areas & zones, branches, staff allocations, delivery zones & vehicle fleet',
        tabs: ['registered-crs', 'operational-hierarchy', 'branches', 'staff-assignments', 'products', 'delivery-zones', 'delivery-settings', 'vehicles', 'operational-alerts']
    },
    {
        id: 'identity',
        title: 'Identity and Contracts',
        description: 'Users, employment contract templates, role matrix & branch permissions',
        tabs: ['contract-types', 'access-control', 'pharmacists', 'login-approvals']
    },
    {
        id: 'experience',
        title: 'System Experience and Launcher',
        description: 'Module launcher ordering & alert badges',
        tabs: ['module-layout']
    },
    {
        id: 'maintenance',
        title: 'Domain and Maintenance',
        description: 'Domain maintenance & system flags',
        tabs: ['system']
    }
];

const EmptyState: React.FC<{
    icon: React.ElementType;
    title: string;
    description: string;
}> = ({ icon: Icon, title, description }) => (
    <div className="flex min-h-[320px] flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/70 p-8 text-center">
        <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-300 shadow-sm">
            <Icon size={24} />
        </div>
        <h3 className="text-sm font-black uppercase tracking-widest text-slate-500">{title}</h3>
        <p className="mt-2 max-w-sm text-sm font-medium leading-6 text-slate-400">{description}</p>
    </div>
);

const BranchInfoItem: React.FC<{
    label: string;
    value?: string | null;
    icon: React.ElementType;
}> = ({ label, value, icon: Icon }) => (
    <div className="rounded-lg border border-slate-100 bg-slate-50 px-3 py-2.5">
        <div className="flex items-center gap-2 text-[9px] font-black uppercase tracking-widest text-slate-400">
            <Icon size={13} className="shrink-0" />
            <span className="break-words">{label}</span>
        </div>
        <p className="mt-1 break-words text-xs font-black leading-5 text-slate-800">{value || 'Not assigned'}</p>
    </div>
);

const DEFAULT_BRANCH_DUTY_RADIUS_M = 50;

const newBranchForm = (): Partial<Branch> => ({
    role: 'branch',
    lat: null,
    lng: null,
    dutyRadiusM: DEFAULT_BRANCH_DUTY_RADIUS_M,
    isSpinEnabled: false,
    isItemsEntryEnabled: true,
    isKPIDashboardEnabled: true
});

const parseOptionalCoordinate = (value: string) => {
    const trimmed = value.trim();
    if (!trimmed) return null;
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? parsed : null;
};

const parseOptionalRadius = (value: string) => {
    const trimmed = value.trim();
    if (!trimmed) return undefined;
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? parsed : undefined;
};

const formatBranchCoordinates = (branch: Partial<Branch>) => {
    if (branch.lat === null || branch.lat === undefined || branch.lng === null || branch.lng === undefined) {
        return 'Not configured';
    }
    return `${Number(branch.lat).toFixed(7)}, ${Number(branch.lng).toFixed(7)}`;
};

const formatBranchDutyRadius = (branch: Partial<Branch>) => {
    if (branch.dutyRadiusM === null || branch.dutyRadiusM === undefined) return `${DEFAULT_BRANCH_DUTY_RADIUS_M} m default`;
    return `${branch.dutyRadiusM} m`;
};

const getAutoAssignedCrForBranch = (branchId?: string, branchName?: string, branchCode?: string) => {
    try {
        const saved = localStorage.getItem('tabarak_registered_crs');
        if (!saved) return null;
        const crs: any[] = JSON.parse(saved);
        return crs.find(c =>
            (branchId && c.linked_branch_id === branchId) ||
            (branchCode && c.linked_branch_name && c.linked_branch_name.includes(branchCode)) ||
            (branchName && c.linked_branch_name && c.linked_branch_name.toLowerCase().includes(branchName.toLowerCase()))
        ) || null;
    } catch (e) {
        return null;
    }
};

const ACCESS_LEVELS: Array<{
    level: 'default' | 'none' | 'read' | 'edit';
    title: string;
    description: string;
    icon: React.ElementType;
    className: string;
}> = [
    {
        level: 'default',
        title: 'Default',
        description: 'Inherit the Branch role default from Users & Roles.',
        icon: RotateCcw,
        className: 'border-slate-200 bg-slate-50 text-slate-600'
    },
    {
        level: 'none',
        title: 'No access',
        description: 'Explicitly hide or block this module for this branch.',
        icon: Lock,
        className: 'border-red-100 bg-red-50 text-red-600'
    },
    {
        level: 'read',
        title: 'Read',
        description: 'View/review access where the module supports read-only behavior.',
        icon: CheckCircle2,
        className: 'border-blue-100 bg-blue-50 text-blue-600'
    },
    {
        level: 'edit',
        title: 'Edit',
        description: 'Full operational access where the module supports write actions.',
        icon: Edit2,
        className: 'border-emerald-100 bg-emerald-50 text-emerald-600'
    }
];

const AccessGuide: React.FC = () => (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
        {ACCESS_LEVELS.map(item => {
            const Icon = item.icon;
            return (
                <div key={item.level} className={`rounded-lg border p-3 ${item.className}`}>
                    <div className="flex items-start gap-3">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/80">
                            <Icon size={16} />
                        </div>
                        <div>
                            <p className="text-[10px] font-black uppercase tracking-widest">{item.title}</p>
                            <p className="mt-1 text-xs font-semibold leading-5 opacity-80">{item.description}</p>
                        </div>
                    </div>
                </div>
            );
        })}
    </div>
);

export const ProjectSettings: React.FC<{
    onBack: () => void;
    onSettingsChange?: (settings: MaintenanceSettings) => void;
    currentRole?: Role;
    mode?: SettingsMode;
}> = ({ onBack, onSettingsChange, currentRole = 'admin', mode: requestedMode = 'combined' }) => {
    const settingsMode = requestedMode as SettingsMode;
    const isAdministrativeRole = !currentRole || currentRole === 'admin' || currentRole === 'manager' || currentRole === 'owner' || currentRole === 'supervisor';
    const canManageSettings = isAdministrativeRole;
    const canManageDeliveryZones = isAdministrativeRole;
    const canApproveLoginRequests = isAdministrativeRole;
    const [showSettingsIndex, setShowSettingsIndex] = useState(false);
    const [activeTab, setActiveTab] = useState<SettingsTab>(() =>
        getVisibleTabsForMode(settingsMode, canManageSettings, canManageDeliveryZones, canApproveLoginRequests)[0] || 'branches'
    );
    const [branches, setBranches] = useState<Branch[]>([]);
    const [branchClassifications, setBranchClassifications] = useState<BranchClassification[]>([]);
    const [pharmacists, setPharmacists] = useState<Pharmacist[]>([]);
    const [pharmacistAssignmentsByBranch, setPharmacistAssignmentsByBranch] = useState<Record<string, string[]>>({});
    const [maintenanceSettings, setMaintenanceSettings] = useState<MaintenanceSettings | null>(null);
    const [maintenanceSettingsError, setMaintenanceSettingsError] = useState<string | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [isSavingMaintenance, setIsSavingMaintenance] = useState(false);
    const [isSavingGuideline, setIsSavingGuideline] = useState(false);
    const [isSavingFooter, setIsSavingFooter] = useState(false);
    const [isSavingLoginBadges, setIsSavingLoginBadges] = useState(false);
    const [uploadingBrandingSlot, setUploadingBrandingSlot] = useState<SystemBrandingAssetSlot | null>(null);
    const [searchTerm, setSearchTerm] = useState('');
    const [currentUserId, setCurrentUserId] = useState<string | undefined>(undefined);

    useEffect(() => {
        supabase.client.auth.getSession().then(({ data }) => {
            setCurrentUserId(data.session?.user?.id);
        });
    }, []);

    // Form States
    const [isBranchModalOpen, setIsBranchModalOpen] = useState(false);
    const [isPharModalOpen, setIsPharModalOpen] = useState(false);
    const [branchForm, setBranchForm] = useState<Partial<Branch>>(newBranchForm);
    const [pharForm, setPharForm] = useState<{ code: string; name: string; isActive: boolean; branchIds: string[]; id?: string }>({
        code: '',
        name: '',
        isActive: true,
        branchIds: []
    });

    // Integrated Delivery Zone Profile States
    const [deliveryProfiles, setDeliveryProfiles] = useState<BranchDeliveryProfile[]>([]);
    const [editingDeliveryBranch, setEditingDeliveryBranch] = useState<Branch | null>(null);
    const [deliveryDraft, setDeliveryDraft] = useState<BranchDeliveryProfileInput | null>(null);
    const [isSavingDeliveryProfile, setIsSavingDeliveryProfile] = useState(false);
    const [isDeliveryModalOpen, setIsDeliveryModalOpen] = useState(false);
    const [branchFilterMode, setBranchFilterMode] = useState<'all' | 'delivery-active' | 'missing-origin'>('all');
    const [branchAreaMap, setBranchAreaMap] = useState<Record<string, string>>(() => controlCenterService.getBranchAreaMapping());

    // Permission States
    const [selectedBranchForPerms, setSelectedBranchForPerms] = useState<string | null>(null);
    const [permissions, setPermissions] = useState<FeaturePermission[]>([]);
    const [branchRoleDefaults, setBranchRoleDefaults] = useState<RolePermission[]>([]);

    useEffect(() => {
        loadData();
    }, []);

    const visibleSettingsTabs = useMemo(
        () => getVisibleTabsForMode(settingsMode, canManageSettings, canManageDeliveryZones, canApproveLoginRequests),
        [canApproveLoginRequests, canManageDeliveryZones, canManageSettings, settingsMode]
    );

    useEffect(() => {
        if (!visibleSettingsTabs.includes(activeTab)) {
            setActiveTab(visibleSettingsTabs[0] || 'login-approvals');
        }
    }, [activeTab, visibleSettingsTabs]);

    const loadData = async () => {
        setIsLoading(true);
        setMaintenanceSettingsError(null);
        try {
            const [b, p, c, assignmentResult, branchDefaults, dProfiles] = await Promise.all([
                supabase.branches.list(),
                supabase.pharmacists.listAll(),
                supabase.delivery.classifications.list(),
                supabase.pharmacists.listAllAssignments(),
                supabase.permissions.listRoleDefaults('branch'),
                branchDeliveryProfileService.listBranchDeliveryProfiles().catch(() => [] as BranchDeliveryProfile[])
            ]);
            setBranches(b);
            setPharmacists(p);
            setBranchClassifications(c);
            setBranchRoleDefaults(branchDefaults);
            setDeliveryProfiles(dProfiles);
            controlCenterService.fetchLiveBranchAreaMapping().then(setBranchAreaMap).catch(() => {});
            const assignmentMap = (assignmentResult || []).reduce<Record<string, string[]>>((map, assignment) => {
                if (!assignment.branch_id || !assignment.pharmacist_id) return map;
                map[assignment.branch_id] = [...(map[assignment.branch_id] || []), assignment.pharmacist_id];
                return map;
            }, {});
            setPharmacistAssignmentsByBranch(assignmentMap);
            try {
                const settings = await supabase.systemSettings.getMaintenanceSettings();
                setMaintenanceSettings(settings);
            } catch (settingsError) {
                setMaintenanceSettings(null);
                setMaintenanceSettingsError(getSystemSettingsErrorMessage(settingsError));
            }
        } catch (err) {
            console.error(err);
        } finally {
            setIsLoading(false);
        }
    };

    const handleToggleMaintenance = async () => {
        if (!maintenanceSettings || isSavingMaintenance) return;

        const nextEnabled = !maintenanceSettings.isMaintenanceModeEnabled;
        if (nextEnabled) {
            const result = await Swal.fire({
                title: 'Enable maintenance mode?',
                text: 'Visitors and branch users will see the maintenance page until you turn it off.',
                icon: 'warning',
                showCancelButton: true,
                confirmButtonText: 'Enable maintenance',
                cancelButtonText: 'Cancel'
            });
            if (!result.isConfirmed) return;
        }

        setIsSavingMaintenance(true);
        try {
            const updated = await supabase.systemSettings.updateMaintenanceSettings({
                isMaintenanceModeEnabled: nextEnabled,
                maintenanceTitle: maintenanceSettings.maintenanceTitle,
                maintenanceMessage: maintenanceSettings.maintenanceMessage
            });
            setMaintenanceSettings(updated);
            onSettingsChange?.(updated);
            Swal.fire({
                icon: 'success',
                title: nextEnabled ? 'Maintenance mode enabled' : 'Maintenance mode disabled',
                toast: true,
                position: 'top-end',
                showConfirmButton: false,
                timer: 2500
            });
        } catch (err: any) {
            Swal.fire('Error', err.message || 'Failed to update maintenance mode', 'error');
        } finally {
            setIsSavingMaintenance(false);
        }
    };

    const handleSaveMaintenanceCopy = async () => {
        if (!maintenanceSettings || isSavingMaintenance) return;
        if (!maintenanceSettings.maintenanceTitle.trim() || !maintenanceSettings.maintenanceMessage.trim()) {
            Swal.fire('Error', 'Maintenance title and message are required', 'error');
            return;
        }

        setIsSavingMaintenance(true);
        try {
            const updated = await supabase.systemSettings.updateMaintenanceSettings({
                maintenanceTitle: maintenanceSettings.maintenanceTitle,
                maintenanceMessage: maintenanceSettings.maintenanceMessage,
                isMaintenanceModeEnabled: maintenanceSettings.isMaintenanceModeEnabled
            });
            setMaintenanceSettings(updated);
            onSettingsChange?.(updated);
            Swal.fire({
                icon: 'success',
                title: 'Maintenance page updated',
                toast: true,
                position: 'top-end',
                showConfirmButton: false,
                timer: 2500
            });
        } catch (err: any) {
            Swal.fire('Error', err.message || 'Failed to save maintenance page', 'error');
        } finally {
            setIsSavingMaintenance(false);
        }
    };

    const handleSavePOSGuideline = async () => {
        if (!maintenanceSettings || isSavingGuideline) return;
        const requiredFields = [
            maintenanceSettings.posGuidelineTitle,
            maintenanceSettings.posGuidelineIntro,
            maintenanceSettings.posGuidelineLostSalesEn,
            maintenanceSettings.posGuidelineShortageEn,
            maintenanceSettings.posGuidelineLostSalesAr,
            maintenanceSettings.posGuidelineShortageAr
        ];

        if (requiredFields.some(value => !value.trim())) {
            Swal.fire('Error', 'All instruction box fields are required', 'error');
            return;
        }

        setIsSavingGuideline(true);
        try {
            const updated = await supabase.systemSettings.updateMaintenanceSettings({
                posGuidelineEnabled: maintenanceSettings.posGuidelineEnabled,
                posGuidelineTitle: maintenanceSettings.posGuidelineTitle,
                posGuidelineIntro: maintenanceSettings.posGuidelineIntro,
                posGuidelineLostSalesEn: maintenanceSettings.posGuidelineLostSalesEn,
                posGuidelineShortageEn: maintenanceSettings.posGuidelineShortageEn,
                posGuidelineLostSalesAr: maintenanceSettings.posGuidelineLostSalesAr,
                posGuidelineShortageAr: maintenanceSettings.posGuidelineShortageAr
            });
            setMaintenanceSettings(updated);
            onSettingsChange?.(updated);
            Swal.fire({
                icon: 'success',
                title: 'Instruction box updated',
                toast: true,
                position: 'top-end',
                showConfirmButton: false,
                timer: 2500
            });
        } catch (err: any) {
            Swal.fire('Error', err.message || 'Failed to save instruction box', 'error');
        } finally {
            setIsSavingGuideline(false);
        }
    };

    const handleSaveFooterSettings = async () => {
        if (!maintenanceSettings || isSavingFooter) return;

        setIsSavingFooter(true);
        try {
            const updated = await supabase.systemSettings.updateMaintenanceSettings({
                pharmacyLogoUrl: maintenanceSettings.pharmacyLogoUrl,
                hubLogoUrl: maintenanceSettings.hubLogoUrl,
                browserIconUrl: maintenanceSettings.browserIconUrl,
                loadingSpinnerUrl: maintenanceSettings.loadingSpinnerUrl,
                footerLogoUrl: maintenanceSettings.footerLogoUrl,
                footerText: maintenanceSettings.footerText
            });
            setMaintenanceSettings(updated);
            onSettingsChange?.(updated);
            Swal.fire({
                icon: 'success',
                title: 'Branding updated',
                toast: true,
                position: 'top-end',
                showConfirmButton: false,
                timer: 2500
            });
        } catch (err: any) {
            Swal.fire('Error', err.message || 'Failed to save branding settings', 'error');
        } finally {
            setIsSavingFooter(false);
        }
    };

    const handleUploadBrandingAsset = async (slot: SystemBrandingAssetSlot, file?: File | null) => {
        if (!file || !maintenanceSettings || uploadingBrandingSlot) return;

        const fieldName = BRANDING_ASSET_FIELD_BY_SLOT[slot];
        setUploadingBrandingSlot(slot);
        try {
            const uploadedUrl = await supabase.systemSettings.uploadBrandingAsset(file, slot);
            const updated = await supabase.systemSettings.updateMaintenanceSettings({ [fieldName]: uploadedUrl });
            setMaintenanceSettings(updated);
            onSettingsChange?.(updated);
            Swal.fire({
                icon: 'success',
                title: 'Logo uploaded',
                text: 'Branding asset was uploaded and saved to system settings.',
                toast: true,
                position: 'top-end',
                showConfirmButton: false,
                timer: 2200
            });
        } catch (err: any) {
            Swal.fire('Upload failed', err?.message || 'Could not upload branding asset.', 'error');
        } finally {
            setUploadingBrandingSlot(null);
        }
    };

    const handleSaveLoginBadges = async () => {
        if (!maintenanceSettings || isSavingLoginBadges) return;

        const loginBadges = maintenanceSettings.loginBadges
            .map(item => item.trim())
            .filter(Boolean)
            .slice(0, 6);

        setIsSavingLoginBadges(true);
        try {
            const updated = await supabase.systemSettings.updateMaintenanceSettings({ loginBadges });
            setMaintenanceSettings(updated);
            onSettingsChange?.(updated);
            Swal.fire({
                icon: 'success',
                title: 'Login badges updated',
                toast: true,
                position: 'top-end',
                showConfirmButton: false,
                timer: 2500
            });
        } catch (err: any) {
            Swal.fire('Error', err.message || 'Failed to save login badges', 'error');
        } finally {
            setIsSavingLoginBadges(false);
        }
    };

    const handleSaveBranch = async () => {
        if (!branchForm.code || !branchForm.name) {
            Swal.fire('Error', 'Code and Name are required', 'error');
            return;
        }
        const branchManagerName = branchForm.branchManagerName?.trim() || '';
        if (branchManagerName && !pharmacists.some(pharmacist => pharmacist.isActive && pharmacist.name === branchManagerName)) {
            Swal.fire('Select registered pharmacist', 'Branch Manager Name must be selected from active registered pharmacists.', 'warning');
            return;
        }
        const hasLat = branchForm.lat !== null && branchForm.lat !== undefined;
        const hasLng = branchForm.lng !== null && branchForm.lng !== undefined;
        if (hasLat !== hasLng) {
            Swal.fire('Incomplete GPS location', 'Latitude and Longitude must be saved together, or both left empty.', 'warning');
            return;
        }
        if (hasLat && (!Number.isFinite(branchForm.lat) || Number(branchForm.lat) < -90 || Number(branchForm.lat) > 90)) {
            Swal.fire('Invalid latitude', 'Latitude must be between -90 and 90.', 'warning');
            return;
        }
        if (hasLng && (!Number.isFinite(branchForm.lng) || Number(branchForm.lng) < -180 || Number(branchForm.lng) > 180)) {
            Swal.fire('Invalid longitude', 'Longitude must be between -180 and 180.', 'warning');
            return;
        }
        const hasRadius = branchForm.dutyRadiusM !== null && branchForm.dutyRadiusM !== undefined;
        if (hasRadius && (!Number.isFinite(branchForm.dutyRadiusM) || Number(branchForm.dutyRadiusM) < 10 || Number(branchForm.dutyRadiusM) > 1000)) {
            Swal.fire('Invalid start radius', 'Start Shift Radius must be between 10 and 1000 meters.', 'warning');
            return;
        }
        try {
            await supabase.branches.upsert({
                ...branchForm,
                branchManagerName,
                role: 'branch',
                dutyRadiusM: branchForm.dutyRadiusM ?? DEFAULT_BRANCH_DUTY_RADIUS_M
            });
            Swal.fire('Success', 'Branch saved successfully', 'success');
            setIsBranchModalOpen(false);
            loadData();
        } catch (err: any) {
            console.error('Save Branch Error:', err);
            Swal.fire('Error', `Failed to save branch: ${err.message || 'Unknown error'}`, 'error');
        }
    };

    const handleDeleteBranch = async (id: string) => {
        const result = await Swal.fire({
            title: 'Remove branch?',
            text: 'This will permanently remove the branch record. Historical records or foreign keys may block the delete.',
            icon: 'warning',
            showCancelButton: true,
            confirmButtonText: 'Yes, remove branch'
        });
        if (result.isConfirmed) {
            try {
                await supabase.branches.delete(id);
                loadData();
                Swal.fire('Deleted!', 'Branch removed.', 'success');
            } catch (err) {
                Swal.fire('Error', 'Failed to delete', 'error');
            }
        }
    };

    const handleDeletePharmacist = async (pharmacist: Pharmacist) => {
        const result = await Swal.fire({
            title: 'Remove pharmacist?',
            text: `${pharmacist.name} will be hidden from selection lists. Historical records will stay intact.`,
            icon: 'warning',
            showCancelButton: true,
            confirmButtonText: 'Yes, remove',
            cancelButtonText: 'Cancel'
        });

        if (result.isConfirmed) {
            try {
                await supabase.pharmacists.delete(pharmacist.id);
                loadData();
                Swal.fire('Removed', 'Pharmacist has been removed from active lists.', 'success');
            } catch (err: any) {
                Swal.fire('Error', err.message || 'Failed to remove pharmacist', 'error');
            }
        }
    };

    const handleSavePharmacist = async () => {
        const normalizedCode = pharForm.code.trim().toUpperCase();
        if (!normalizedCode) {
            Swal.fire('Error', 'Pharmacist code is required', 'error');
            return;
        }
        if (!/^[A-Z0-9_-]+$/.test(normalizedCode)) {
            Swal.fire('Error', 'Pharmacist code can only contain letters, numbers, underscore, or dash', 'error');
            return;
        }
        if (!pharForm.name) {
            Swal.fire('Error', 'Pharmacist name is required', 'error');
            return;
        }
        try {
            await supabase.pharmacists.upsert({ id: pharForm.id, code: normalizedCode, name: pharForm.name, isActive: pharForm.isActive }, pharForm.branchIds);
            Swal.fire('Success', 'Pharmacist saved successfully', 'success');
            setIsPharModalOpen(false);
            loadData();
        } catch (err: any) {
            console.error('Save Pharmacist Error:', err);
            Swal.fire('Error', `Failed to save pharmacist: ${err.message || 'Unknown error'}`, 'error');
        }
    };

    const loadPermissions = async (branchId: string) => {
        setSelectedBranchForPerms(branchId);
        const perms = await supabase.permissions.listForBranch(branchId);
        setPermissions(perms);
    };

    const handleUpdatePermission = async (featureName: string, accessLevel: 'read' | 'edit' | 'none') => {
        if (!selectedBranchForPerms) return;
        try {
            await supabase.permissions.upsert({
                branchId: selectedBranchForPerms,
                featureName,
                accessLevel
            });
            // Update local state
            setPermissions(prev => {
                const existingIdx = prev.findIndex(p => p.featureName === featureName);
                if (existingIdx >= 0) {
                    const newPerms = [...prev];
                    newPerms[existingIdx].accessLevel = accessLevel;
                    return newPerms;
                }
                return [...prev, { id: '', branchId: selectedBranchForPerms, featureName, accessLevel }];
            });
        } catch (err) {
            Swal.fire('Error', 'Failed to update permission', 'error');
        }
    };

    const handleClearPermission = async (featureName: string) => {
        if (!selectedBranchForPerms) return;
        try {
            await supabase.permissions.deleteForBranch(selectedBranchForPerms, featureName);
            setPermissions(prev => prev.filter(permission => permission.featureName !== featureName));
        } catch (err) {
            Swal.fire('Error', 'Failed to clear permission override', 'error');
        }
    };

    const getBranchRoleDefaultAccess = (featureName: string): 'read' | 'edit' | 'none' =>
        branchRoleDefaults.find(permission => permission.featureName === featureName)?.accessLevel || 'none';

    const getEffectiveBranchAccess = (featureName: string): 'read' | 'edit' | 'none' =>
        permissions.find(permission => permission.featureName === featureName)?.accessLevel || getBranchRoleDefaultAccess(featureName);

    const branchClassificationMap = useMemo(() => {
        const map = new Map<string, BranchClassification>();
        branchClassifications.forEach(classification => map.set(classification.branchId, classification));
        return map;
    }, [branchClassifications]);

    const deliveryProfileByBranchId = useMemo(() => {
        return new Map(deliveryProfiles.map(p => [p.branchId, p]));
    }, [deliveryProfiles]);

    const operationalAreas = useMemo(() => controlCenterService.getAreas(), []);
    const areaSupervisors = useMemo(() => controlCenterService.getSupervisors(), []);

    const handleOpenDeliveryModal = (branch: Branch) => {
        const profile = deliveryProfileByBranchId.get(branch.id);
        setEditingDeliveryBranch(branch);
        setDeliveryDraft({
            branchId: branch.id,
            originBlockNumber: profile?.originBlockNumber || '',
            coreRadiusKm: profile?.coreRadiusKm ?? 3,
            standardRadiusKm: profile?.standardRadiusKm ?? 5,
            extendedRadiusKm: profile?.extendedRadiusKm ?? 8,
            targetDeliveryMinutes: profile?.targetDeliveryMinutes ?? 25,
            warningDeliveryMinutes: profile?.warningDeliveryMinutes ?? 35,
            isDeliveryEnabled: profile?.isDeliveryEnabled ?? true,
            notes: profile?.notes || ''
        });
        setIsDeliveryModalOpen(true);
    };

    const handleSaveDeliveryProfile = async () => {
        if (!editingDeliveryBranch || !deliveryDraft || isSavingDeliveryProfile) return;
        const origin = deliveryDraft.originBlockNumber.trim();
        if (!origin) {
            Swal.fire('Origin Block Required', 'Please specify the branch origin block number before saving.', 'warning');
            return;
        }
        if (deliveryDraft.coreRadiusKm > deliveryDraft.standardRadiusKm || deliveryDraft.standardRadiusKm > deliveryDraft.extendedRadiusKm) {
            Swal.fire('Invalid Radius Order', 'Radius bands must follow order: Core <= Standard <= Extended.', 'warning');
            return;
        }

        setIsSavingDeliveryProfile(true);
        try {
            const saved = await branchDeliveryProfileService.upsertBranchDeliveryProfile({
                ...deliveryDraft,
                originBlockNumber: origin
            });
            setDeliveryProfiles(prev => {
                const next = prev.filter(p => p.branchId !== editingDeliveryBranch.id);
                next.push(saved);
                return next;
            });
            setIsDeliveryModalOpen(false);
            setEditingDeliveryBranch(null);
            setDeliveryDraft(null);
            Swal.fire({
                icon: 'success',
                title: 'Delivery Profile Saved',
                text: `${editingDeliveryBranch.code} delivery parameters have been updated.`,
                timer: 1600,
                showConfirmButton: false
            });
        } catch (error: any) {
            Swal.fire('Save Failed', error?.message || 'Could not save delivery profile.', 'error');
        } finally {
            setIsSavingDeliveryProfile(false);
        }
    };

    const filteredBranches = branches.filter(b => {
        const q = searchTerm.toLowerCase();
        const classification = branchClassificationMap.get(b.id);
        const profile = deliveryProfileByBranchId.get(b.id);

        if (branchFilterMode === 'delivery-active') {
            if (!profile?.isDeliveryEnabled || !profile?.originBlockNumber) return false;
        } else if (branchFilterMode === 'missing-origin') {
            if (profile?.originBlockNumber) return false;
        }

        return (
            b.name.toLowerCase().includes(q) ||
            b.code.toLowerCase().includes(q) ||
            (classification?.area || '').toLowerCase().includes(q) ||
            (classification?.supervisorName || '').toLowerCase().includes(q) ||
            (b.branchManagerName || '').toLowerCase().includes(q) ||
            (b.nhraLicenseNo || '').toLowerCase().includes(q) ||
            (b.crNumber || '').toLowerCase().includes(q) ||
            (profile?.originBlockNumber || '').toLowerCase().includes(q)
        );
    });

    const filteredPharmacists = pharmacists.filter(p =>
        p.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (p.code || '').toLowerCase().includes(searchTerm.toLowerCase())
    );

    const selectedBranchAssignedPharmacistIds = useMemo(
        () => new Set(branchForm.id ? (pharmacistAssignmentsByBranch[branchForm.id] || []) : []),
        [branchForm.id, pharmacistAssignmentsByBranch]
    );

    const branchManagerOptions = useMemo(() => {
        return pharmacists
            .filter(pharmacist => pharmacist.isActive)
            .slice()
            .sort((a, b) => {
                const assignmentRank = Number(selectedBranchAssignedPharmacistIds.has(b.id)) - Number(selectedBranchAssignedPharmacistIds.has(a.id));
                if (assignmentRank !== 0) return assignmentRank;
                return (a.code || '').localeCompare(b.code || '') || a.name.localeCompare(b.name);
            });
    }, [pharmacists, selectedBranchAssignedPharmacistIds]);

    const currentBranchManagerName = branchForm.branchManagerName?.trim() || '';
    const selectedBranchManagerOption = branchManagerOptions.find(pharmacist => pharmacist.name === currentBranchManagerName);
    const selectedBranchManagerOptionValue = selectedBranchManagerOption?.id || currentBranchManagerName;
    const assignedBranchManagerOptionCount = branchManagerOptions.filter(pharmacist => selectedBranchAssignedPharmacistIds.has(pharmacist.id)).length;

    const selectedBranch = branches.find(branch => branch.id === selectedBranchForPerms);
    const modeMeta = SETTINGS_MODE_META[settingsMode];
    const activeTabMeta = TAB_META[activeTab];
    const maintenanceEnabled = maintenanceSettings?.isMaintenanceModeEnabled === true;
    const pharmacyPreviewLogoUrl = maintenanceSettings?.pharmacyLogoUrl?.trim() || DEFAULT_PHARMACY_LOGO_URL;
    const hubPreviewLogoUrl = maintenanceSettings?.hubLogoUrl?.trim() || DEFAULT_HUB_LOGO_URL;
    const browserPreviewIconUrl = maintenanceSettings?.browserIconUrl?.trim() || pharmacyPreviewLogoUrl;
    const loadingSpinnerPreviewUrl = maintenanceSettings?.loadingSpinnerUrl?.trim() || DEFAULT_LOADING_SPINNER_URL;
    const configuredFooterLogoUrl = maintenanceSettings?.footerLogoUrl?.trim() ?? '';
    const footerPreviewLogoUrl = configuredFooterLogoUrl || hubPreviewLogoUrl;
    const footerPreviewText = maintenanceSettings?.footerText?.trim() ?? 'HUB';
    const showFooterPreviewText = Boolean(footerPreviewText) && footerPreviewText.toLowerCase() !== 'hub';
    const brandingAssets = maintenanceSettings
        ? [
            {
                slot: 'pharmacy' as const,
                keyName: 'pharmacyLogoUrl' as const,
                title: 'Pharmacy logo',
                helper: 'Login, header, loading screen, HR print, and public flows.',
                recommended: 'Best: 512 x 512 PNG/WebP or SVG, transparent background.',
                value: maintenanceSettings.pharmacyLogoUrl,
                placeholder: 'Upload pharmacy logo'
            },
            {
                slot: 'hub' as const,
                keyName: 'hubLogoUrl' as const,
                title: 'HUB login logo',
                helper: 'Large animated HUB/logo artwork on the login page.',
                recommended: 'Best: 1200 x 360 SVG/PNG, transparent background.',
                value: maintenanceSettings.hubLogoUrl,
                placeholder: 'Upload HUB logo'
            },
            {
                slot: 'browser-icon' as const,
                keyName: 'browserIconUrl' as const,
                title: 'Browser icon',
                helper: 'Favicon shown in the browser tab.',
                recommended: 'Best: 512 x 512 PNG/SVG, simple mark, transparent background.',
                value: maintenanceSettings.browserIconUrl,
                placeholder: 'Upload favicon'
            },
            {
                slot: 'spinner' as const,
                keyName: 'loadingSpinnerUrl' as const,
                title: 'Loading spinner',
                helper: 'Shown while the app connects and inside public verification flows.',
                recommended: 'Best: 512 x 512 SVG/PNG/WebP, centered mark, transparent background.',
                value: maintenanceSettings.loadingSpinnerUrl,
                placeholder: 'Upload spinner'
            },
            {
                slot: 'footer' as const,
                keyName: 'footerLogoUrl' as const,
                title: 'Footer logo',
                helper: 'Optional footer override. Empty uses the HUB login logo.',
                recommended: 'Best: 900 x 300 SVG/PNG, dark/colored logo; footer renders it white.',
                value: maintenanceSettings.footerLogoUrl,
                placeholder: 'Upload footer logo'
            }
        ]
        : [];
    const visibleRecordCount = activeTab === 'branches'
        ? filteredBranches.length
        : activeTab === 'pharmacists'
            ? filteredPharmacists.length
            : activeTab === 'permissions'
                ? branches.length
                : 0;
    const selectedBranchPermissionCount = FEATURES.filter(feature => {
        return getEffectiveBranchAccess(feature.id) !== 'none';
    }).length;

    return (
        <div className="admin-settings min-h-screen w-full min-w-0 bg-slate-50 px-4 pb-6 pt-3 sm:px-8 sm:pt-6">
            <div className="w-full min-w-0 space-y-4 lg:space-y-6">
                <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4 sm:pb-5">
                    <div>
                        <h1 className="text-[1.65rem] font-semibold tracking-tight text-slate-950 sm:text-[2rem]">{modeMeta.title}</h1>
                        {maintenanceEnabled && <p role="status" className="mt-1 flex items-center gap-2 text-sm text-amber-800">
                            <span className="size-1.5 rounded-full bg-amber-600" aria-hidden="true" />Maintenance active
                        </p>}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        <button type="button" onClick={loadData} disabled={isLoading}
                            className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-800 hover:bg-slate-100 disabled:opacity-60">
                            <RotateCcw size={16} className={isLoading ? 'animate-spin' : ''} /> Refresh
                        </button>
                        <BackToModulesButton onClick={onBack} />
                    </div>
                </header>
                <div className="grid min-w-0 items-start gap-4 lg:grid-cols-[minmax(14rem,17rem)_minmax(0,1fr)] lg:gap-7">
                    <button type="button" aria-controls="admin-settings-index" aria-expanded={showSettingsIndex}
                        onClick={() => setShowSettingsIndex(value => !value)}
                        className="flex min-h-11 items-center justify-between gap-2 rounded-lg border border-slate-300 bg-white px-3 text-start text-sm font-semibold text-slate-800 lg:hidden">
                        {showSettingsIndex ? 'Hide settings index' : 'Browse settings'}
                        <ChevronRight aria-hidden="true" className={`size-4 text-slate-600 ${showSettingsIndex ? 'rotate-90' : ''}`} />
                    </button>
                    <nav id="admin-settings-index" aria-label="Admin settings"
                        className={`grid-cols-1 divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white lg:grid ${showSettingsIndex ? 'grid' : 'hidden'}`}>
                        {PILLARS.map(pillar => {
                            const tabs = pillar.tabs.filter(tab => visibleSettingsTabs.includes(tab));
                            if (!tabs.length) return null;
                            return (
                                <section key={pillar.id} className="space-y-1.5 p-2.5">
                                    <h2 className="px-2.5 pt-1 text-xs font-semibold leading-snug text-slate-600">{pillar.title}</h2>
                                    <ul>
                                        {tabs.map(tab => {
                                            const active = activeTab === tab;
                                            const { icon: TabIcon, label } = TAB_META[tab];
                                            return <li key={tab}>
                                                <button type="button" aria-current={active ? 'page' : undefined} onClick={() => { setActiveTab(tab); setShowSettingsIndex(false); }}
                                                    className={`flex min-h-10 w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-start text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-600 ${active
                                                        ? 'bg-indigo-100 font-semibold text-indigo-950'
                                                        : 'text-slate-700 hover:bg-slate-100'}`}>
                                                    <TabIcon aria-hidden="true" className="size-4 shrink-0" />
                                                    {label}
                                                </button>
                                            </li>;
                                        })}
                                    </ul>
                                </section>
                            );
                        })}
                    </nav>

                    <main className="min-w-0 space-y-3">
                        <section className="border-b border-slate-200 pb-3 sm:pb-4">
                            <div className="flex flex-col gap-6 xl:flex-row xl:items-center xl:justify-between">
                                <h2 className="text-xl font-semibold tracking-tight text-slate-900">{activeTabMeta.label}</h2>

                                <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                                    {activeTab !== 'system' && activeTab !== 'access-control' && activeTab !== 'login-approvals' && activeTab !== 'delivery-zones' && activeTab !== 'module-layout' && (
                                        <div className="relative min-w-0 w-full sm:w-64 md:w-72 xl:w-80 shrink-0">
                                            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                                            <input
                                                type="text"
                                                aria-label={activeTab === 'pharmacists' ? 'Search people' : 'Search settings records'}
                                                placeholder={activeTab === 'pharmacists' ? 'Search name or code...' : 'Search records...'}
                                                value={searchTerm}
                                                onChange={e => setSearchTerm(e.target.value)}
                                                className="h-10 w-full rounded-lg border border-slate-300 bg-white px-10 text-sm placeholder:text-slate-600 outline-none focus:border-indigo-600 focus:ring-2 focus:ring-indigo-100"
                                            />
                                            <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 rounded-md bg-white px-2 py-1 text-[10px] font-semibold tabular-nums text-slate-600">
                                                {visibleRecordCount}
                                            </span>
                                        </div>
                                    )}

                                    {canManageSettings && (activeTab === 'branches' || activeTab === 'pharmacists') && (
                                        <button
                                            onClick={() => {
                                                if (activeTab === 'branches') {
                                                    setBranchForm(newBranchForm());
                                                    setIsBranchModalOpen(true);
                                                } else {
                                                    setPharForm({ code: '', name: '', isActive: true, branchIds: [] });
                                                    setIsPharModalOpen(true);
                                                }
                                            }}
                                            className="btn-primary shrink-0 whitespace-nowrap rounded-xl text-[10px] uppercase tracking-widest"
                                        >
                                            <Plus size={18} />
                                            Add {activeTab === 'branches' ? 'Branch' : 'Person'}
                                        </button>
                                    )}
                                </div>
                            </div>
                        </section>

                        <div className="admin-settings-panel min-w-0 rounded-lg border border-slate-200 bg-white">
                    {isLoading ? (
                        <div className="flex flex-col items-center justify-center h-[560px] space-y-4">
                            <div className="w-12 h-12 border-4 border-slate-100 border-t-indigo-600 rounded-full animate-spin"></div>
                            <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Loading settings...</span>
                        </div>
                    ) : (
                        <div className="min-w-0 p-2 sm:p-5 md:p-6">
                            {activeTab === 'registered-crs' && (
                                <RegisteredCrsSection branches={branches} />
                            )}

                            {activeTab === 'contract-types' && (
                                currentRole === 'owner' || currentRole === 'admin'
                                    ? <SharedContractTemplates canWrite />
                                    : <ContractTypesSection />
                            )}

                            {activeTab === 'login-approvals' && (
                                <BranchLoginApprovalsSection
                                    settings={maintenanceSettings}
                                    settingsError={maintenanceSettingsError}
                                    onSettingsChange={updatedSettings => {
                                        setMaintenanceSettings(updatedSettings);
                                        onSettingsChange?.(updatedSettings);
                                    }}
                                />
                            )}

                            {activeTab === 'module-layout' && (
                                <ModuleDisplaySettingsSection
                                    settings={maintenanceSettings}
                                    settingsError={maintenanceSettingsError}
                                    onSettingsChange={updatedSettings => {
                                        setMaintenanceSettings(updatedSettings);
                                        onSettingsChange?.(updatedSettings);
                                    }}
                                />
                            )}

                            {activeTab === 'branches' && (
                                <div className="space-y-6">
                                    {/* Filter Pills & Stats Ribbon */}
                                    <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-3 rounded-2xl border border-slate-200 shadow-2xs">
                                        <div className="flex items-center gap-1.5">
                                            <button
                                                type="button"
                                                onClick={() => setBranchFilterMode('all')}
                                                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                                                    branchFilterMode === 'all'
                                                        ? 'bg-slate-900 text-white shadow-xs'
                                                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                                                }`}
                                            >
                                                All Branches ({branches.length})
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setBranchFilterMode('delivery-active')}
                                                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                                                    branchFilterMode === 'delivery-active'
                                                        ? 'bg-indigo-600 text-white shadow-xs'
                                                        : 'bg-white text-slate-700 border border-slate-200 hover:border-indigo-300 hover:text-indigo-700'
                                                }`}
                                            >
                                                <CheckCircle2 size={13} />
                                                <span>Delivery Active ({deliveryProfiles.filter(p => p.isDeliveryEnabled && p.originBlockNumber).length})</span>
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setBranchFilterMode('missing-origin')}
                                                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                                                    branchFilterMode === 'missing-origin'
                                                        ? 'bg-indigo-600 text-white shadow-xs'
                                                        : 'bg-white text-slate-700 border border-slate-200 hover:border-indigo-300 hover:text-indigo-700'
                                                }`}
                                            >
                                                <AlertTriangle size={13} />
                                                <span>Missing Origin ({branches.length - deliveryProfiles.filter(p => p.originBlockNumber).length})</span>
                                            </button>
                                        </div>

                                        <p className="text-xs font-semibold text-slate-400">
                                            Showing {filteredBranches.length} of {branches.length} branches
                                        </p>
                                    </div>

                                    {/* Branch Cards Listing */}
                                    {filteredBranches.length === 0 ? (
                                        <EmptyState
                                            icon={Store}
                                            title="No branches found"
                                            description="Try another search term or filter to locate operational branches."
                                        />
                                    ) : (
                                        <div className="space-y-4">
                                            {filteredBranches.map(branch => {
                                                const classification = branchClassificationMap.get(branch.id);
                                                const deliveryProfile = deliveryProfileByBranchId.get(branch.id);
                                                const assignedAreaId = branchAreaMap[branch.id];
                                                const assignedArea = operationalAreas.find(a => a.id === assignedAreaId);
                                                const assignedSupervisor = areaSupervisors.find(s => s.id === assignedArea?.supervisor_id);

                                                const effectiveAreaName = classification?.area || assignedArea?.name_en || 'Not recorded';
                                                const effectiveSupervisorName = classification?.supervisorName || assignedSupervisor?.name || 'Not recorded';

                                                const autoAssignedCr = getAutoAssignedCrForBranch(branch.id, branch.name, branch.code);
                                                const displayCrVal = autoAssignedCr
                                                    ? `${autoAssignedCr.cr_number} (${autoAssignedCr.cr_name})`
                                                    : (branch.crNumber || 'Not assigned');

                                                const isDeliveryActive = Boolean(deliveryProfile?.isDeliveryEnabled && deliveryProfile?.originBlockNumber);
                                                const assignedPharmacists = pharmacistAssignmentsByBranch[branch.id] || [];

                                                return (
                                                    <article
                                                        key={branch.id}
                                                        className="group overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition-all hover:border-slate-200 hover:shadow-md"
                                                    >
                                                        {/* Card Top Header */}
                                                        <div className="p-5 border-b border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-4 bg-slate-50/40">
                                                            <div className="flex items-start gap-3.5 min-w-0">
                                                                <div className="w-12 h-12 rounded-xl bg-slate-50 text-slate-700 border border-slate-200/80 flex items-center justify-center font-black text-sm shrink-0 shadow-2xs">
                                                                    {branch.code}
                                                                </div>
                                                                <div className="min-w-0">
                                                                    <div className="flex flex-wrap items-center gap-2">
                                                                        <h3 className="text-base font-black text-slate-950 truncate">
                                                                            {branch.name}
                                                                        </h3>
                                                                        <span className="text-[10px] font-black px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200 uppercase">
                                                                            {branch.code}
                                                                        </span>
                                                                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-50 text-slate-700 border border-slate-200/60">
                                                                            Operational Branch
                                                                        </span>
                                                                    </div>
                                                                    <div className="flex flex-wrap items-center gap-3 mt-1.5 text-xs text-slate-500 font-medium">
                                                                        <span className="flex items-center gap-1.5 font-bold text-slate-700">
                                                                            <Layers className="w-3.5 h-3.5 text-slate-700" />
                                                                            <span>{effectiveAreaName}</span>
                                                                        </span>
                                                                        <span>·</span>
                                                                        <span className="flex items-center gap-1.5">
                                                                            <UserCheck className="w-3.5 h-3.5 text-slate-700" />
                                                                            <span>Supervisor: <strong className="text-slate-800 font-bold">{effectiveSupervisorName}</strong></span>
                                                                        </span>
                                                                        {isDeliveryActive ? (
                                                                            <>
                                                                                <span>·</span>
                                                                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-bold">
                                                                                    <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                                                                    <span>Delivery Active · Block {deliveryProfile?.originBlockNumber}</span>
                                                                                </span>
                                                                            </>
                                                                        ) : (
                                                                            <>
                                                                                <span>·</span>
                                                                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 text-[11px] font-bold">
                                                                                    <AlertTriangle className="w-3 h-3 text-amber-600" />
                                                                                    <span>Delivery Origin Unset</span>
                                                                                </span>
                                                                            </>
                                                                        )}
                                                                    </div>
                                                                </div>
                                                            </div>

                                                            {/* Action Buttons */}
                                                            <div className="flex items-center gap-2 shrink-0">
                                                                <button
                                                                    type="button"
                                                                    onClick={() => handleOpenDeliveryModal(branch)}
                                                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white text-slate-700 border border-slate-200 hover:border-indigo-300 hover:text-indigo-700 text-xs font-bold transition-all cursor-pointer shadow-2xs"
                                                                    title="Configure Delivery Zone origin block, service radii, and dispatch SLAs"
                                                                >
                                                                    <MapPinned className="w-3.5 h-3.5 text-red-700" />
                                                                    <span>Delivery Zone</span>
                                                                </button>

                                                                <button
                                                                    type="button"
                                                                    onClick={() => {
                                                                        setBranchForm({
                                                                            ...branch,
                                                                            dutyRadiusM: branch.dutyRadiusM ?? DEFAULT_BRANCH_DUTY_RADIUS_M
                                                                        });
                                                                        setIsBranchModalOpen(true);
                                                                    }}
                                                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 text-xs font-bold transition-all cursor-pointer"
                                                                    title="Edit Branch Configuration"
                                                                >
                                                                    <Edit2 className="w-3.5 h-3.5 text-slate-600" />
                                                                    <span>Edit Branch</span>
                                                                </button>

                                                                <button
                                                                    type="button"
                                                                    onClick={() => handleDeleteBranch(branch.id)}
                                                                    className="p-2 rounded-xl text-slate-500 hover:text-red-700 hover:bg-red-50 transition-colors cursor-pointer"
                                                                    title="Delete Branch"
                                                                >
                                                                    <Trash2 className="w-3.5 h-3.5" />
                                                                </button>
                                                            </div>
                                                        </div>

                                                        {/* Card Body: 3-Column Specifications Grid */}
                                                        <div className="p-5 grid grid-cols-1 md:grid-cols-3 gap-5 divide-y md:divide-y-0 md:divide-x divide-slate-100">
                                                            {/* Column 1: Identity & Compliance */}
                                                            <div className="space-y-3 pt-3 md:pt-0">
                                                                <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                                                                    Supervisory & Compliance
                                                                </p>
                                                                <div className="space-y-2 text-xs">
                                                                    <div className="flex items-center justify-between">
                                                                        <span className="text-slate-400 font-medium">Branch Manager:</span>
                                                                        <span className="text-slate-800 font-bold">{branch.branchManagerName || 'Unassigned'}</span>
                                                                    </div>
                                                                    <div className="flex items-center justify-between">
                                                                        <span className="text-slate-400 font-medium">Commercial Reg.:</span>
                                                                        <span className="text-slate-800 font-bold truncate max-w-[160px]" title={displayCrVal}>{displayCrVal}</span>
                                                                    </div>
                                                                    <div className="flex items-center justify-between">
                                                                        <span className="text-slate-400 font-medium">NHRA License:</span>
                                                                        <span className="text-slate-800 font-bold">{branch.nhraLicenseNo || 'Pending'}</span>
                                                                    </div>
                                                                    <div className="flex items-center justify-between">
                                                                        <span className="text-slate-400 font-medium">GPS Geofence:</span>
                                                                        <span className="text-slate-800 font-bold tabular-nums">
                                                                            {formatBranchCoordinates(branch)} ({branch.dutyRadiusM ?? 50}m)
                                                                        </span>
                                                                    </div>
                                                                </div>
                                                            </div>

                                                            {/* Column 2: MERGED DELIVERY ZONE */}
                                                            <div className="space-y-3 pt-3 md:pt-0 md:pl-5 bg-slate-50 rounded-xl p-3">
                                                                <div className="flex items-center justify-between">
                                                                    <p className="text-[10px] font-black uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                                                                        <MapPinned className="w-3 h-3 text-slate-600" />
                                                                        <span>Integrated Delivery Zone</span>
                                                                    </p>
                                                                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded inline-flex items-center gap-1.5 border border-slate-200 bg-white text-slate-700`}>
                                                                        <SettingsStatusDot tone={deliveryProfile?.isDeliveryEnabled ? 'emerald' : 'slate'} />
                                                                        {deliveryProfile?.isDeliveryEnabled ? 'Active' : 'Paused'}
                                                                    </span>
                                                                </div>

                                                                <div className="space-y-2 text-xs">
                                                                    <div className="flex items-center justify-between">
                                                                        <span className="text-slate-500 font-medium">Origin Block:</span>
                                                                        <strong className="text-slate-950 font-black">
                                                                            {deliveryProfile?.originBlockNumber ? `Block ${deliveryProfile.originBlockNumber}` : 'Not configured'}
                                                                        </strong>
                                                                    </div>
                                                                    <div className="flex items-center justify-between">
                                                                        <span className="text-slate-500 font-medium">Service Radii:</span>
                                                                        <span className="text-slate-800 font-bold tabular-nums">
                                                                            Core: {deliveryProfile?.coreRadiusKm ?? 3}km · Std: {deliveryProfile?.standardRadiusKm ?? 5}km · Ext: {deliveryProfile?.extendedRadiusKm ?? 8}km
                                                                        </span>
                                                                    </div>
                                                                    <div className="flex items-center justify-between">
                                                                        <span className="text-slate-500 font-medium">Delivery SLA:</span>
                                                                        <span className="text-slate-800 font-bold tabular-nums">
                                                                            Target: {deliveryProfile?.targetDeliveryMinutes ?? 25}m | Warning: {deliveryProfile?.warningDeliveryMinutes ?? 35}m
                                                                        </span>
                                                                    </div>
                                                                    {deliveryProfile?.notes && (
                                                                        <p className="text-[11px] text-slate-500 italic truncate" title={deliveryProfile.notes}>
                                                                            "{deliveryProfile.notes}"
                                                                        </p>
                                                                    )}
                                                                </div>
                                                            </div>

                                                            {/* Column 3: Capabilities & Staffing */}
                                                            <div className="space-y-3 pt-3 md:pt-0 md:pl-5">
                                                                <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                                                                    Modules & Workforce
                                                                </p>
                                                                <div className="space-y-2 text-xs">
                                                                    <div className="flex items-center justify-between">
                                                                        <span className="text-slate-400 font-medium">Assigned Staff:</span>
                                                                        <span className="text-slate-800 font-bold">
                                                                            {assignedPharmacists.length} Pharmacist{assignedPharmacists.length === 1 ? '' : 's'} Assigned
                                                                        </span>
                                                                    </div>
                                                                    <div className="flex items-center gap-1.5 pt-1">
                                                                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold inline-flex items-center gap-1.5 border border-slate-200 bg-slate-100 text-slate-700`}>
                                                                            <SettingsStatusDot tone={branch.isItemsEntryEnabled ? 'emerald' : 'slate'} />
                                                                            POS Items · {branch.isItemsEntryEnabled ? 'Enabled' : 'Disabled'}
                                                                        </span>
                                                                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold inline-flex items-center gap-1.5 border border-slate-200 bg-slate-100 text-slate-700`}>
                                                                            <SettingsStatusDot tone={branch.isKPIDashboardEnabled ? 'emerald' : 'slate'} />
                                                                            KPI Dashboard · {branch.isKPIDashboardEnabled ? 'Enabled' : 'Disabled'}
                                                                        </span>
                                                                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold inline-flex items-center gap-1.5 border border-slate-200 bg-slate-100 text-slate-700`}>
                                                                            <SettingsStatusDot tone={branch.isSpinEnabled ? 'emerald' : 'slate'} />
                                                                            Spin & Win · {branch.isSpinEnabled ? 'Enabled' : 'Disabled'}
                                                                        </span>
                                                                    </div>
                                                                </div>
                                                            </div>
                                                        </div>
                                                    </article>
                                                );
                                            })}
                                        </div>
                                    )}
                                </div>
                            )}

                            {activeTab === 'operational-hierarchy' && (
                                <OperationalAreasZonesSection branches={branches} canEdit={canManageSettings} />
                            )}

                            {activeTab === 'staff-assignments' && (
                                <BranchStaffAllocationSection branches={branches} canEdit={canManageSettings} />
                            )}

                            {activeTab === 'products' && (
                                <ProductManagementSection />
                            )}

                            {activeTab === 'delivery-zones' && (
                                <DeliveryZonesSection branches={branches} canEdit={canManageDeliveryZones} />
                            )}

                            {activeTab === 'delivery-settings' && (
                                <DeliverySettings />
                            )}

                            {activeTab === 'vehicles' && (
                                <VehicleManager />
                            )}

                            {activeTab === 'operational-alerts' && (
                                <OperationalRenewalsSettingsSection />
                            )}

                            {activeTab === 'pharmacists' && (
                                filteredPharmacists.length === 0 ? (
                                    <EmptyState
                                        icon={Users}
                                        title="No people found"
                                        description="Try another search term or add a new specialist profile."
                                    />
                                ) : (
                                    <div className="overflow-x-auto rounded border border-slate-200">
                                        <table className="w-full min-w-[580px] text-sm">
                                            <caption className="sr-only">People roster</caption>
                                            <thead className="bg-slate-50 text-xs text-slate-600">
                                                <tr>{['Code', 'Name', 'Branches', 'Status', 'Actions'].map(label =>
                                                    <th key={label} scope="col" className="px-3 py-2">{label}</th>)}</tr>
                                            </thead>
                                            <tbody className="divide-y divide-slate-100">
                                                {filteredPharmacists.map(phar => {
                                                    const assignedBranches = branches
                                                        .filter(branch => (pharmacistAssignmentsByBranch[branch.id] || []).includes(phar.id))
                                                        .sort((a, b) => a.name.localeCompare(b.name));
                                                    return (
                                                        <tr key={phar.id}>
                                                            <td className="whitespace-nowrap px-3 py-2 font-mono text-xs">{phar.code || 'No code'}</td>
                                                            <th scope="row" className="px-3 py-2">{phar.name}</th>
                                                            <td className="px-3 py-2 text-slate-600">{assignedBranches.map(branch => branch.code || branch.name).join(', ') || 'No branch assigned'}</td>
                                                            <td className="whitespace-nowrap px-3 py-2">
                                                                <span aria-hidden="true" className={`me-2 inline-block size-1.5 rounded-full ${phar.isActive ? 'bg-emerald-600' : 'bg-slate-400'}`} />
                                                                {phar.isActive ? 'Active' : 'Inactive'}
                                                            </td>
                                                            <td className="whitespace-nowrap px-3 py-2">
                                                                <button type="button" onClick={async () => {
                                                                    const branchIds = await supabase.pharmacists.listBranchIdsForPharmacist(phar.id);
                                                                    setPharForm({ id: phar.id, code: phar.code || '', name: phar.name,
                                                                        isActive: phar.isActive, branchIds: branchIds || [] });
                                                                    setIsPharModalOpen(true);
                                                                }} className="rounded px-2 py-1 text-indigo-700 hover:bg-indigo-50">Edit</button>
                                                                <button type="button" onClick={() => handleDeletePharmacist(phar)}
                                                                    className="rounded px-2 py-1 text-slate-600 hover:text-red-700 hover:bg-red-50">Delete</button>
                                                            </td>
                                                        </tr>
                                                    );
                                                })}
                                            </tbody>
                                        </table>
                                    </div>
                                )
                            )}

                            {activeTab === 'access-control' && (
                                <AccessControlSection currentUserId={currentUserId} settings={maintenanceSettings} />
                            )}

                            {activeTab === 'system' && maintenanceSettingsError && (
                                <div className="rounded-lg border border-amber-200 bg-amber-50 p-5 shadow-sm">
                                    <div className="flex items-start gap-4">
                                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-amber-500 text-white shadow-sm">
                                            <AlertTriangle size={22} />
                                        </div>
                                        <div>
                                            <p className="text-[10px] font-black uppercase tracking-[0.2em] text-amber-700">System settings blocked</p>
                                            <h2 className="mt-1 text-xl font-black tracking-tight text-amber-950">Settings could not be loaded from Supabase</h2>
                                            <p className="mt-2 max-w-3xl text-sm font-bold leading-6 text-amber-800">
                                                The app is not treating defaults as saved settings. Resolve migrations, RLS, or connectivity before changing maintenance mode, footer branding, or POS instruction copy.
                                            </p>
                                            <p className="mt-3 break-words rounded-lg border border-amber-200 bg-white/70 px-3 py-2 text-xs font-semibold leading-5 text-amber-800">
                                                {maintenanceSettingsError}
                                            </p>
                                            <button onClick={loadData} className="mt-4 btn-secondary text-[10px] uppercase tracking-widest">
                                                <RotateCcw size={15} /> Retry settings load
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            )}

                            {activeTab === 'system' && maintenanceSettings && (
                                <div className="space-y-6">
                                    <div className={`rounded-lg border p-5 shadow-sm ${maintenanceSettings.isMaintenanceModeEnabled ? 'border-amber-200 bg-amber-50' : 'border-emerald-200 bg-emerald-50'}`}>
                                        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
                                            <div className="flex items-start gap-4">
                                                <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-lg shadow-sm ${maintenanceSettings.isMaintenanceModeEnabled ? 'bg-amber-500 text-white' : 'bg-emerald-500 text-white'}`}>
                                                    {maintenanceSettings.isMaintenanceModeEnabled ? <Wrench size={24} /> : <CheckCircle2 size={24} />}
                                                </div>
                                                <div>
                                                    <p className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-500">Domain maintenance control</p>
                                                    <h2 className="mt-1 text-2xl font-black tracking-tight text-slate-950">
                                                        {maintenanceSettings.isMaintenanceModeEnabled ? 'Maintenance mode is active' : 'Application is online'}
                                                    </h2>
                                                    <p className="mt-2 max-w-2xl text-sm font-medium leading-6 text-slate-600">
                                                        When enabled, visitors and branch users will see the maintenance page before entering the app. Admin and manager accounts can still sign in to turn it off.
                                                    </p>
                                                </div>
                                            </div>
                                            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                                                <span className={`rounded-lg border px-3 py-2 text-[10px] font-black uppercase tracking-widest ${
                                                    maintenanceSettings.isMaintenanceModeEnabled
                                                        ? 'border-amber-200 bg-white text-amber-700'
                                                        : 'border-emerald-200 bg-white text-emerald-700'
                                                }`}>
                                                    {maintenanceSettings.isMaintenanceModeEnabled ? 'Public paused' : 'Public live'}
                                                </span>
                                                <button
                                                    onClick={handleToggleMaintenance}
                                                    disabled={isSavingMaintenance}
                                                    className={`btn-primary min-w-[190px] justify-center text-[10px] uppercase tracking-widest ${maintenanceSettings.isMaintenanceModeEnabled ? '!border-slate-900 !bg-slate-900 hover:!bg-slate-800' : ''} disabled:cursor-not-allowed disabled:opacity-60`}
                                                >
                                                    <Power size={18} />
                                                    {maintenanceSettings.isMaintenanceModeEnabled ? 'Turn off' : 'Turn on'}
                                                </button>
                                            </div>
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-1 gap-5 xl:grid-cols-[1fr_0.9fr]">
                                        <section className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
                                            <div className="mb-5 flex items-center gap-3">
                                                <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-indigo-200/10 bg-indigo-600/5 text-indigo-700 shadow-sm">
                                                    <AlertTriangle size={18} />
                                                </div>
                                                <div>
                                                    <h3 className="text-sm font-black tracking-tight text-slate-900">Maintenance page message</h3>
                                                    <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Public copy shown on the domain</p>
                                                </div>
                                            </div>
                                            <div className="space-y-4">
                                                <div className="space-y-2">
                                                    <label className="text-[10px] font-black uppercase tracking-widest text-slate-500">Title</label>
                                                    <input
                                                        type="text"
                                                        value={maintenanceSettings.maintenanceTitle}
                                                        onChange={e => setMaintenanceSettings({ ...maintenanceSettings, maintenanceTitle: e.target.value })}
                                                        className="w-full rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm font-bold outline-none transition-all focus:border-indigo-200/40 focus:ring-2 focus:ring-indigo-500/10"
                                                    />
                                                </div>
                                                <div className="space-y-2">
                                                    <label className="text-[10px] font-black uppercase tracking-widest text-slate-500">Message</label>
                                                    <textarea
                                                        value={maintenanceSettings.maintenanceMessage}
                                                        onChange={e => setMaintenanceSettings({ ...maintenanceSettings, maintenanceMessage: e.target.value })}
                                                        rows={5}
                                                        className="w-full resize-none rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm font-medium leading-6 outline-none transition-all focus:border-indigo-200/40 focus:ring-2 focus:ring-indigo-500/10"
                                                    />
                                                </div>
                                                <button
                                                    onClick={handleSaveMaintenanceCopy}
                                                    disabled={isSavingMaintenance}
                                                    className="btn-primary text-[10px] uppercase tracking-widest disabled:cursor-not-allowed disabled:opacity-60"
                                                >
                                                    <Save size={18} />
                                                    Save message
                                                </button>
                                            </div>
                                        </section>

                                        <aside className="overflow-hidden rounded-lg border border-slate-200 bg-slate-950 text-white shadow-sm">
                                            <div className="border-b border-white/10 p-5">
                                                <p className="text-[10px] font-black uppercase tracking-[0.2em] text-white/40">Preview</p>
                                                <h3 className="mt-1 text-sm font-black text-white">What visitors will see</h3>
                                            </div>
                                            <div className="p-5">
                                                <div className="rounded-lg border border-white/10 bg-white/[0.03] p-5">
                                                    <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-lg bg-indigo-600 text-white">
                                                        <Wrench size={24} />
                                                    </div>
                                                    <h3 className="text-2xl font-black tracking-tight">{maintenanceSettings.maintenanceTitle || 'Maintenance title'}</h3>
                                                    <p className="mt-3 text-sm font-medium leading-7 text-white/60">{maintenanceSettings.maintenanceMessage || 'Maintenance message'}</p>
                                                    <div className="mt-6 h-2 overflow-hidden rounded-full bg-white/10">
                                                        <div className="h-full w-2/3 rounded-full bg-indigo-600"></div>
                                                    </div>
                                                </div>
                                            </div>
                                        </aside>
                                    </div>

                                    <section className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
                                        <div className="mb-5 flex items-start gap-3">
                                            <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-indigo-200/10 bg-indigo-600/5 text-indigo-700 shadow-sm">
                                                <FileText size={18} />
                                            </div>
                                            <div>
                                                <h3 className="text-sm font-black tracking-tight text-slate-900">Branding & logos</h3>
                                                <p className="mt-1 text-xs font-semibold leading-5 text-slate-500">Control the logos used in login, header, loading, footer, and the browser tab.</p>
                                            </div>
                                        </div>

                                        <div className="grid grid-cols-1 gap-5 xl:grid-cols-[1fr_0.9fr]">
                                            <div className="space-y-4">
                                                <div className="rounded-lg border border-indigo-200/10 bg-indigo-600/5 p-4">
                                                    <p className="text-[10px] font-black uppercase tracking-[0.18em] text-indigo-700">Recommended upload format</p>
                                                    <p className="mt-1 text-xs font-semibold leading-5 text-slate-600">
                                                        Use SVG when available. For raster files, use PNG/WebP with transparent background. Maximum file size is 5MB.
                                                    </p>
                                                </div>
                                                <div className="grid grid-cols-1 gap-4 2xl:grid-cols-2">
                                                    {brandingAssets.map(item => (
                                                        <div key={item.slot} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                                                            <div className="mb-3 flex items-start justify-between gap-3">
                                                                <div>
                                                                    <p className="text-xs font-black uppercase tracking-widest text-slate-700">{item.title}</p>
                                                                    <p className="mt-1 text-[11px] font-bold leading-5 text-slate-400">{item.helper}</p>
                                                                </div>
                                                                <ImageIcon className="h-4 w-4 shrink-0 text-indigo-700" />
                                                            </div>
                                                            <div className="mb-3 flex h-32 items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50 p-4">
                                                                {item.value?.trim() ? (
                                                                    <img src={item.value} alt={`${item.title} preview`} className="max-h-full max-w-full object-contain" />
                                                                ) : (
                                                                    <div className="text-center">
                                                                        <ImageIcon className="mx-auto h-6 w-6 text-slate-300" />
                                                                        <p className="mt-2 text-[10px] font-black uppercase tracking-widest text-slate-400">No uploaded logo</p>
                                                                    </div>
                                                                )}
                                                            </div>
                                                            <p className="mb-3 rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-[11px] font-bold leading-5 text-slate-500">
                                                                {item.recommended}
                                                            </p>
                                                            <label className="mb-3 flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-indigo-200/15 bg-indigo-600/5 px-3 py-2 text-[10px] font-black uppercase tracking-widest text-indigo-700 transition hover:bg-indigo-600/10">
                                                                <UploadCloud className="h-3.5 w-3.5" />
                                                                {uploadingBrandingSlot === item.slot ? 'Uploading...' : item.placeholder}
                                                                <input
                                                                    type="file"
                                                                    accept="image/png,image/jpeg,image/webp,image/svg+xml"
                                                                    className="hidden"
                                                                    disabled={!!uploadingBrandingSlot || isSavingFooter}
                                                                    onChange={event => {
                                                                        const file = event.target.files?.[0];
                                                                        event.currentTarget.value = '';
                                                                        handleUploadBrandingAsset(item.slot, file);
                                                                    }}
                                                                />
                                                            </label>
                                                            <label className="block text-[10px] font-black uppercase tracking-widest text-slate-400">Advanced URL</label>
                                                            <input
                                                                type="text"
                                                                value={item.value}
                                                                onChange={event => setMaintenanceSettings({ ...maintenanceSettings, [item.keyName]: event.target.value })}
                                                                maxLength={500}
                                                                placeholder="Upload an image or paste a public image URL"
                                                                className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 outline-none transition-all focus:border-indigo-200/40 focus:ring-2 focus:ring-indigo-500/10"
                                                            />
                                                        </div>
                                                    ))}
                                                </div>
                                                <div className="space-y-2">
                                                    <label className="text-[10px] font-black uppercase tracking-widest text-slate-500">Footer text</label>
                                                    <input
                                                        type="text"
                                                        value={maintenanceSettings.footerText}
                                                        onChange={e => setMaintenanceSettings({ ...maintenanceSettings, footerText: e.target.value })}
                                                        maxLength={120}
                                                        placeholder="HUB"
                                                        className="w-full rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm font-black outline-none transition-all focus:border-indigo-200/40 focus:ring-2 focus:ring-indigo-500/10"
                                                    />
                                                </div>
                                                <div className="flex flex-wrap gap-2">
                                                    <button
                                                        onClick={handleSaveFooterSettings}
                                                        disabled={isSavingFooter || !!uploadingBrandingSlot}
                                                        className="btn-primary text-[10px] uppercase tracking-widest disabled:cursor-not-allowed disabled:opacity-60"
                                                    >
                                                        <Save size={18} />
                                                        Save branding
                                                    </button>
                                                    <button
                                                        onClick={() => setMaintenanceSettings({
                                                            ...maintenanceSettings,
                                                            pharmacyLogoUrl: '',
                                                            hubLogoUrl: '',
                                                            browserIconUrl: '',
                                                            loadingSpinnerUrl: '',
                                                            footerLogoUrl: '',
                                                            footerText: 'HUB'
                                                        })}
                                                        disabled={!!uploadingBrandingSlot}
                                                        className="btn-secondary text-[10px] uppercase tracking-widest disabled:cursor-not-allowed disabled:opacity-60"
                                                    >
                                                        <RotateCcw size={16} />
                                                        Clear logo URLs
                                                    </button>
                                                </div>
                                            </div>

                                            <aside className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                                                <p className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">Preview</p>
                                                <div className="mt-3 grid grid-cols-1 gap-3">
                                                    <div className="rounded-lg border border-slate-200 bg-white p-4">
                                                        <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">Login / Header</p>
                                                        <div className="mt-3 flex items-center gap-3">
                                                            <img
                                                                src={pharmacyPreviewLogoUrl}
                                                                alt="Pharmacy logo preview"
                                                                className="h-11 w-11 rounded-lg object-cover"
                                                            />
                                                            <p className="text-lg font-black text-slate-950">Tabarak Pharmacy</p>
                                                        </div>
                                                    </div>
                                                    <div className="rounded-lg border border-slate-200 px-4 py-5" style={{ backgroundColor: '#0f172a' }}>
                                                        <p className="mb-3 text-[10px] font-black uppercase tracking-widest text-white/40">HUB hero</p>
                                                        <img
                                                            src={hubPreviewLogoUrl}
                                                            alt="HUB logo preview"
                                                            className="h-20 w-full object-contain"
                                                        />
                                                        <p className="mt-3 text-center text-[10px] font-black uppercase tracking-[0.18em] text-white">Developed by Ahmed Elsherbini</p>
                                                    </div>
                                                    <div className="rounded-lg border border-slate-200 bg-white p-4">
                                                        <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">Browser icon</p>
                                                        <div className="mt-3 flex items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                                                            <img
                                                                src={browserPreviewIconUrl}
                                                                alt="Browser icon preview"
                                                                className="h-6 w-6 rounded object-cover"
                                                            />
                                                            <span className="text-xs font-black text-slate-700">hub | Tabarak Pharmacy</span>
                                                        </div>
                                                    </div>
                                                    <div className="rounded-lg border border-slate-200 bg-white p-4">
                                                        <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">Loading spinner</p>
                                                        <div className="mt-3 flex items-center gap-3">
                                                            <img
                                                                src={loadingSpinnerPreviewUrl}
                                                                alt="Loading spinner preview"
                                                                className="h-14 w-14 object-contain"
                                                            />
                                                            <span className="text-xs font-bold leading-5 text-slate-500">Used while the app connects.</span>
                                                        </div>
                                                    </div>
                                                </div>
                                                <div className="mt-3 rounded-lg border border-slate-200 px-4 py-4" style={{ backgroundColor: '#0f172a' }}>
                                                    <div className="flex items-center gap-3">
                                                        <img
                                                            src={footerPreviewLogoUrl}
                                                            alt="HUB logo preview"
                                                            className="h-12 w-32 object-contain object-left brightness-0 invert"
                                                        />
                                                        {showFooterPreviewText && (
                                                            <p className="text-2xl font-black leading-none text-white">{footerPreviewText}</p>
                                                        )}
                                                    </div>
                                                </div>
                                            </aside>
                                        </div>
                                    </section>

                                    <section className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
                                        <div className="mb-5 flex items-start gap-3">
                                            <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-indigo-200/10 bg-indigo-600/5 text-indigo-700 shadow-sm">
                                                <Lock size={18} />
                                            </div>
                                            <div>
                                                <h3 className="text-sm font-black tracking-tight text-slate-900">Login page badges</h3>
                                                <p className="mt-1 text-xs font-semibold leading-5 text-slate-500">Control the small badges shown on the login page. Leave empty to show no badges.</p>
                                            </div>
                                        </div>

                                        <div className="grid grid-cols-1 gap-5 xl:grid-cols-[1fr_0.9fr]">
                                            <div className="space-y-4">
                                                <div className="space-y-2">
                                                    <label className="text-[10px] font-black uppercase tracking-widest text-slate-500">Badges, one per line</label>
                                                    <textarea
                                                        value={(maintenanceSettings.loginBadges || []).join('\n')}
                                                        onChange={e => setMaintenanceSettings({
                                                            ...maintenanceSettings,
                                                            loginBadges: e.target.value
                                                                .split('\n')
                                                                .map(item => item.trim())
                                                                .slice(0, 6)
                                                        })}
                                                        maxLength={480}
                                                        rows={5}
                                                        placeholder="Example: Manager Approved Access"
                                                        className="w-full resize-none rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm font-bold outline-none transition-all focus:border-indigo-200/40 focus:ring-2 focus:ring-indigo-500/10"
                                                    />
                                                    <p className="text-xs font-semibold text-slate-400">Maximum 6 badges. Blank lines are ignored.</p>
                                                </div>
                                                <div className="flex flex-wrap gap-2">
                                                    <button
                                                        onClick={handleSaveLoginBadges}
                                                        disabled={isSavingLoginBadges}
                                                        className="btn-primary text-[10px] uppercase tracking-widest disabled:cursor-not-allowed disabled:opacity-60"
                                                    >
                                                        <Save size={18} />
                                                        Save badges
                                                    </button>
                                                    <button
                                                        onClick={() => setMaintenanceSettings({ ...maintenanceSettings, loginBadges: [] })}
                                                        className="btn-secondary text-[10px] uppercase tracking-widest"
                                                    >
                                                        <RotateCcw size={16} />
                                                        Clear badges
                                                    </button>
                                                </div>
                                            </div>

                                            <aside className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                                                <p className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">Preview</p>
                                                <div className="mt-3 rounded-lg border border-slate-800 bg-slate-950 px-4 py-5">
                                                    {(maintenanceSettings.loginBadges || []).filter(Boolean).length > 0 ? (
                                                        <div className="flex flex-col items-center gap-3">
                                                            {maintenanceSettings.loginBadges.filter(Boolean).map((badge, index) => (
                                                                <span key={`${badge}-${index}`} className="rounded-xl border border-white/10 bg-white/5 px-5 py-3 text-center text-xs font-bold uppercase tracking-widest text-slate-300">
                                                                    {badge}
                                                                </span>
                                                            ))}
                                                        </div>
                                                    ) : (
                                                        <p className="text-center text-xs font-bold text-slate-500">No login badges will be shown.</p>
                                                    )}
                                                </div>
                                            </aside>
                                        </div>
                                    </section>

                                    <section className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
                                        <div className="mb-5 flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                                            <div className="flex items-start gap-3">
                                                <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-indigo-200/10 bg-indigo-600/5 text-indigo-700 shadow-sm">
                                                    <ShoppingCart size={18} />
                                                </div>
                                                <div>
                                                    <h3 className="text-sm font-black tracking-tight text-slate-900">Lost Sales & Shortage instruction box</h3>
                                                    <p className="mt-1 max-w-2xl text-xs font-semibold leading-5 text-slate-500">
                                                        Control the Attention / تنبيه message shown before branch users submit Lost Sales or Shortage records.
                                                    </p>
                                                </div>
                                            </div>
                                            <label className="flex cursor-pointer items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                                                <span className="text-[10px] font-black uppercase tracking-widest text-slate-500">
                                                    {maintenanceSettings.posGuidelineEnabled ? 'Enabled' : 'Disabled'}
                                                </span>
                                                <input
                                                    type="checkbox"
                                                    checked={maintenanceSettings.posGuidelineEnabled}
                                                    onChange={e => setMaintenanceSettings({ ...maintenanceSettings, posGuidelineEnabled: e.target.checked })}
                                                    className="sr-only peer"
                                                />
                                                <span className="relative h-6 w-11 rounded-full bg-slate-200 transition-colors peer-checked:bg-indigo-600 after:absolute after:left-[2px] after:top-[2px] after:h-5 after:w-5 after:rounded-full after:border after:border-slate-300 after:bg-white after:transition-all after:content-[''] peer-checked:after:translate-x-full peer-checked:after:border-white" />
                                            </label>
                                        </div>

                                        <div className="grid grid-cols-1 gap-5 xl:grid-cols-[1fr_0.9fr]">
                                            <div className="space-y-4">
                                                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                                                    <div className="space-y-2">
                                                        <label className="text-[10px] font-black uppercase tracking-widest text-slate-500">Title</label>
                                                        <input
                                                            type="text"
                                                            value={maintenanceSettings.posGuidelineTitle}
                                                            onChange={e => setMaintenanceSettings({ ...maintenanceSettings, posGuidelineTitle: e.target.value })}
                                                            maxLength={60}
                                                            className="w-full rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm font-bold outline-none transition-all focus:border-indigo-200/40 focus:ring-2 focus:ring-indigo-500/10"
                                                        />
                                                    </div>
                                                    <div className="space-y-2">
                                                        <label className="text-[10px] font-black uppercase tracking-widest text-slate-500">Intro message</label>
                                                        <input
                                                            type="text"
                                                            value={maintenanceSettings.posGuidelineIntro}
                                                            onChange={e => setMaintenanceSettings({ ...maintenanceSettings, posGuidelineIntro: e.target.value })}
                                                            maxLength={110}
                                                            className="w-full rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm font-bold outline-none transition-all focus:border-indigo-200/40 focus:ring-2 focus:ring-indigo-500/10"
                                                        />
                                                    </div>
                                                </div>

                                                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                                                    <div className="space-y-2">
                                                        <label className="text-[10px] font-black uppercase tracking-widest text-slate-500">Lost Sales rule - English</label>
                                                        <textarea
                                                            value={maintenanceSettings.posGuidelineLostSalesEn}
                                                            onChange={e => setMaintenanceSettings({ ...maintenanceSettings, posGuidelineLostSalesEn: e.target.value })}
                                                            maxLength={120}
                                                            rows={2}
                                                            className="w-full resize-none rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm font-medium leading-5 outline-none transition-all focus:border-indigo-200/40 focus:ring-2 focus:ring-indigo-500/10"
                                                        />
                                                    </div>
                                                    <div className="space-y-2">
                                                        <label className="text-[10px] font-black uppercase tracking-widest text-slate-500">Shortage rule - English</label>
                                                        <textarea
                                                            value={maintenanceSettings.posGuidelineShortageEn}
                                                            onChange={e => setMaintenanceSettings({ ...maintenanceSettings, posGuidelineShortageEn: e.target.value })}
                                                            maxLength={120}
                                                            rows={2}
                                                            className="w-full resize-none rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm font-medium leading-5 outline-none transition-all focus:border-indigo-200/40 focus:ring-2 focus:ring-indigo-500/10"
                                                        />
                                                    </div>
                                                    <div className="space-y-2">
                                                        <label className="text-[10px] font-black uppercase tracking-widest text-slate-500">Lost Sales rule - Arabic</label>
                                                        <textarea
                                                            dir="rtl"
                                                            value={maintenanceSettings.posGuidelineLostSalesAr}
                                                            onChange={e => setMaintenanceSettings({ ...maintenanceSettings, posGuidelineLostSalesAr: e.target.value })}
                                                            maxLength={120}
                                                            rows={2}
                                                            className="w-full resize-none rounded-lg border border-slate-200 bg-slate-50 p-3 text-right text-sm font-bold leading-5 outline-none transition-all focus:border-indigo-200/40 focus:ring-2 focus:ring-indigo-500/10"
                                                        />
                                                    </div>
                                                    <div className="space-y-2">
                                                        <label className="text-[10px] font-black uppercase tracking-widest text-slate-500">Shortage rule - Arabic</label>
                                                        <textarea
                                                            dir="rtl"
                                                            value={maintenanceSettings.posGuidelineShortageAr}
                                                            onChange={e => setMaintenanceSettings({ ...maintenanceSettings, posGuidelineShortageAr: e.target.value })}
                                                            maxLength={120}
                                                            rows={2}
                                                            className="w-full resize-none rounded-lg border border-slate-200 bg-slate-50 p-3 text-right text-sm font-bold leading-5 outline-none transition-all focus:border-indigo-200/40 focus:ring-2 focus:ring-indigo-500/10"
                                                        />
                                                    </div>
                                                </div>

                                                <button
                                                    onClick={handleSavePOSGuideline}
                                                    disabled={isSavingGuideline}
                                                    className="btn-primary text-[10px] uppercase tracking-widest disabled:cursor-not-allowed disabled:opacity-60"
                                                >
                                                    <Save size={18} />
                                                    Save instruction box
                                                </button>
                                            </div>

                                            <aside className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                                                <p className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">Preview</p>
                                                <div className="mt-3 overflow-hidden rounded-lg border border-indigo-200/10 bg-white shadow-sm">
                                                    <div className="border-b border-indigo-200/10 bg-indigo-600/5 px-4 py-3">
                                                        <p className="text-[10px] font-black uppercase tracking-[0.18em] text-indigo-700">Before logging records</p>
                                                        <h4 className="mt-1 text-xl font-black text-slate-950">{maintenanceSettings.posGuidelineTitle}</h4>
                                                        <p className="mt-1 text-xs font-semibold leading-5 text-slate-500">{maintenanceSettings.posGuidelineIntro}</p>
                                                    </div>
                                                    <div className="p-4">
                                                        <div className="mb-3 flex justify-center">
                                                            <div className="flex items-center rounded-full border border-indigo-200/10 bg-slate-50 p-1">
                                                                <span className="rounded-full bg-indigo-600 px-4 py-1.5 text-[10px] font-black uppercase tracking-widest text-white">Lost Sales</span>
                                                                <span className="px-4 py-1.5 text-[10px] font-black uppercase tracking-widest text-slate-500">Shortage</span>
                                                            </div>
                                                        </div>
                                                        <div className="grid gap-3 md:grid-cols-2">
                                                            <div className="rounded-lg border border-slate-200 p-3">
                                                                <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">English</p>
                                                                <p className="mt-2 text-xs font-bold text-slate-700"><span className="text-indigo-700">Lost Sales:</span> {maintenanceSettings.posGuidelineLostSalesEn}</p>
                                                                <p className="mt-2 text-xs font-bold text-slate-700"><span className="text-indigo-700">Shortage:</span> {maintenanceSettings.posGuidelineShortageEn}</p>
                                                            </div>
                                                            <div className="rounded-lg border border-slate-200 p-3 text-right" dir="rtl">
                                                                <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">عربي</p>
                                                                <p className="mt-2 text-xs font-bold text-slate-700"><span className="text-indigo-700">Lost Sales:</span> {maintenanceSettings.posGuidelineLostSalesAr}</p>
                                                                <p className="mt-2 text-xs font-bold text-slate-700"><span className="text-indigo-700">Shortage:</span> {maintenanceSettings.posGuidelineShortageAr}</p>
                                                            </div>
                                                        </div>
                                                    </div>
                                                </div>
                                            </aside>
                                        </div>
                                    </section>
                                </div>
                            )}
                        </div>
                    )}
                        </div>
                    </main>
                </div>
            </div>

            {/* Integrated Delivery Zone Configuration Modal */}
            {isDeliveryModalOpen && editingDeliveryBranch && deliveryDraft && (
                <div
                    className="fixed inset-0 bg-slate-950/40 backdrop-blur-md z-[100] flex items-center justify-center p-4 sm:p-6"
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="delivery-modal-title"
                    aria-describedby="delivery-modal-description"
                >
                    <div className="flex max-h-[calc(100vh-3rem)] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border border-white/20 bg-white/95 shadow-2xl backdrop-blur-xl animate-in zoom-in-95 duration-300">
                        <span id="delivery-modal-description" className="sr-only">
                            Configuration form for branch origin block, delivery service radii, and dispatch SLAs.
                        </span>
                        
                        {/* Modal Header */}
                        <div className="shrink-0 border-b border-slate-200/60 bg-slate-50/70 p-5 sm:p-6">
                            <div className="flex items-start justify-between gap-4">
                                <div className="flex items-center gap-3.5">
                                    <div className="w-12 h-12 rounded-2xl bg-red-50 text-red-700 border border-red-200/80 flex items-center justify-center font-black text-sm shrink-0 shadow-xs">
                                        <MapPinned size={22} className="text-red-700" />
                                    </div>
                                    <div className="min-w-0">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <h3 id="delivery-modal-title" className="text-xl font-black text-slate-950 uppercase tracking-tight">
                                                Delivery Zone & Dispatch Profile
                                            </h3>
                                            <span className="text-[10px] font-black px-2 py-0.5 rounded bg-red-100/70 text-red-800 uppercase tracking-wider">
                                                {editingDeliveryBranch.code}
                                            </span>
                                        </div>
                                        <p className="text-xs font-semibold text-slate-500 mt-1">
                                            {editingDeliveryBranch.name} · Bahrain Logistics Origin & Radius Bands
                                        </p>
                                    </div>
                                </div>
                                <button
                                    onClick={() => {
                                        setIsDeliveryModalOpen(false);
                                        setEditingDeliveryBranch(null);
                                        setDeliveryDraft(null);
                                    }}
                                    className="group flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white shadow-sm transition-all hover:border-red-300 hover:bg-red-50 active:scale-95"
                                >
                                    <X size={20} className="text-slate-500 group-hover:text-red-700" />
                                </button>
                            </div>
                        </div>

                        {/* Modal Body */}
                        <div className="custom-scrollbar flex-1 overflow-y-auto p-5 sm:p-6 space-y-6">
                            {/* Section 1: Origin Block & Delivery Status */}
                            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                                <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
                                    <div>
                                        <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">Section 1</p>
                                        <h4 className="text-sm font-black uppercase tracking-tight text-slate-900 mt-0.5">
                                            Branch Origin Block & Delivery Activation
                                        </h4>
                                    </div>
                                    <span className={`px-2.5 py-1 rounded-full text-xs font-black ${
                                        deliveryDraft.isDeliveryEnabled ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-slate-100 text-slate-500 border border-slate-200'
                                    }`}>
                                        {deliveryDraft.isDeliveryEnabled ? 'Delivery Active' : 'Delivery Paused'}
                                    </span>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                                    <div className="space-y-2">
                                        <label className="text-[10px] font-black uppercase tracking-widest text-slate-500">
                                            Origin Block Number (Bahrain Central Address)
                                        </label>
                                        <div className="relative">
                                            <MapPinned className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                                            <input
                                                type="text"
                                                value={deliveryDraft.originBlockNumber}
                                                onChange={e => setDeliveryDraft({ ...deliveryDraft, originBlockNumber: e.target.value.trim() })}
                                                placeholder="e.g. 736, 328, 905"
                                                className="w-full bg-slate-50 border-2 border-slate-200 p-3 pl-10 rounded-xl outline-none text-sm font-black focus:border-red-700 focus:bg-white focus:ring-4 focus:ring-red-700/10 transition-all uppercase"
                                            />
                                        </div>
                                        <p className="text-[11px] text-slate-400 font-medium">
                                            The official Bahrain block where this pharmacy branch is physically located for dispatch rings.
                                        </p>
                                    </div>

                                    <div className="space-y-2">
                                        <label className="text-[10px] font-black uppercase tracking-widest text-slate-500">
                                            Dispatch Operations Switch
                                        </label>
                                        <div className="flex items-center justify-between p-3.5 rounded-xl border border-slate-200 bg-slate-50">
                                            <div>
                                                <p className="text-xs font-black text-slate-900">Active Delivery Orders</p>
                                                <p className="text-[10px] text-slate-400 font-medium">Accept and route orders from this branch</p>
                                            </div>
                                            <label className="relative inline-flex cursor-pointer items-center shrink-0">
                                                <input
                                                    type="checkbox"
                                                    checked={deliveryDraft.isDeliveryEnabled}
                                                    onChange={e => setDeliveryDraft({ ...deliveryDraft, isDeliveryEnabled: e.target.checked })}
                                                    className="sr-only peer"
                                                />
                                                <div className="h-7 w-12 rounded-full bg-slate-200 peer peer-checked:bg-indigo-600 peer-focus:outline-none after:absolute after:left-[2px] after:top-[2px] after:h-6 after:w-6 after:rounded-full after:border after:border-slate-300 after:bg-white after:transition-all peer-checked:after:translate-x-full peer-checked:after:border-white"></div>
                                            </label>
                                        </div>
                                    </div>
                                </div>
                            </section>

                            {/* Section 2: Service Radii Bands */}
                            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                                <div className="border-b border-slate-100 pb-3 mb-4">
                                    <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">Section 2</p>
                                    <h4 className="text-sm font-black uppercase tracking-tight text-slate-900 mt-0.5">
                                        Centroid Service Distance Rings (Kilometers)
                                    </h4>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                                    <div className="p-4 rounded-xl border border-emerald-100 bg-emerald-50/40 space-y-2">
                                        <div className="flex items-center justify-between">
                                            <span className="text-[10px] font-black uppercase tracking-widest text-emerald-800">Core Ring</span>
                                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800">Priority</span>
                                        </div>
                                        <div className="relative">
                                            <input
                                                type="number"
                                                min="0.5"
                                                max="50"
                                                step="0.5"
                                                value={deliveryDraft.coreRadiusKm}
                                                onChange={e => setDeliveryDraft({ ...deliveryDraft, coreRadiusKm: parseFloat(e.target.value) || 0 })}
                                                className="w-full bg-white border border-emerald-200 p-2.5 pr-10 rounded-lg outline-none text-base font-black text-slate-900 tabular-nums focus:ring-2 focus:ring-emerald-500/20"
                                            />
                                            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">km</span>
                                        </div>
                                        <p className="text-[10px] text-slate-500 font-medium">Immediate hyper-local neighborhood deliveries</p>
                                    </div>

                                    <div className="p-4 rounded-xl border border-blue-100 bg-blue-50/40 space-y-2">
                                        <div className="flex items-center justify-between">
                                            <span className="text-[10px] font-black uppercase tracking-widest text-blue-800">Standard Ring</span>
                                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-blue-100 text-blue-800">Regular</span>
                                        </div>
                                        <div className="relative">
                                            <input
                                                type="number"
                                                min="0.5"
                                                max="50"
                                                step="0.5"
                                                value={deliveryDraft.standardRadiusKm}
                                                onChange={e => setDeliveryDraft({ ...deliveryDraft, standardRadiusKm: parseFloat(e.target.value) || 0 })}
                                                className="w-full bg-white border border-blue-200 p-2.5 pr-10 rounded-lg outline-none text-base font-black text-slate-900 tabular-nums focus:ring-2 focus:ring-blue-500/20"
                                            />
                                            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">km</span>
                                        </div>
                                        <p className="text-[10px] text-slate-500 font-medium">Standard fleet dispatch operational radius</p>
                                    </div>

                                    <div className="p-4 rounded-xl border border-purple-100 bg-purple-50/40 space-y-2">
                                        <div className="flex items-center justify-between">
                                            <span className="text-[10px] font-black uppercase tracking-widest text-purple-800">Extended Ring</span>
                                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-purple-100 text-purple-800">Outer</span>
                                        </div>
                                        <div className="relative">
                                            <input
                                                type="number"
                                                min="0.5"
                                                max="50"
                                                step="0.5"
                                                value={deliveryDraft.extendedRadiusKm}
                                                onChange={e => setDeliveryDraft({ ...deliveryDraft, extendedRadiusKm: parseFloat(e.target.value) || 0 })}
                                                className="w-full bg-white border border-purple-200 p-2.5 pr-10 rounded-lg outline-none text-base font-black text-slate-900 tabular-nums focus:ring-2 focus:ring-purple-500/20"
                                            />
                                            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">km</span>
                                        </div>
                                        <p className="text-[10px] text-slate-500 font-medium">Extended coverage border before cutoff</p>
                                    </div>
                                </div>
                            </section>

                            {/* Section 3: SLA Targets & Warnings */}
                            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                                <div className="border-b border-slate-100 pb-3 mb-4">
                                    <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">Section 3</p>
                                    <h4 className="text-sm font-black uppercase tracking-tight text-slate-900 mt-0.5">
                                        Target & Alert SLA Thresholds (Minutes)
                                    </h4>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <div className="space-y-2">
                                        <label className="text-[10px] font-black uppercase tracking-widest text-slate-500">
                                            Target Delivery Time (Commitment)
                                        </label>
                                        <div className="relative">
                                            <Clock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-emerald-600" />
                                            <input
                                                type="number"
                                                min="5"
                                                max="180"
                                                value={deliveryDraft.targetDeliveryMinutes}
                                                onChange={e => setDeliveryDraft({ ...deliveryDraft, targetDeliveryMinutes: parseInt(e.target.value) || 0 })}
                                                className="w-full bg-slate-50 border-2 border-slate-200 p-3 pl-10 pr-12 rounded-xl outline-none text-sm font-black text-slate-900 tabular-nums focus:border-red-700 focus:bg-white"
                                            />
                                            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">mins</span>
                                        </div>
                                    </div>

                                    <div className="space-y-2">
                                        <label className="text-[10px] font-black uppercase tracking-widest text-slate-500">
                                            Warning Alert Threshold (Overdue SLA)
                                        </label>
                                        <div className="relative">
                                            <AlertTriangle className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-amber-500" />
                                            <input
                                                type="number"
                                                min="5"
                                                max="240"
                                                value={deliveryDraft.warningDeliveryMinutes}
                                                onChange={e => setDeliveryDraft({ ...deliveryDraft, warningDeliveryMinutes: parseInt(e.target.value) || 0 })}
                                                className="w-full bg-slate-50 border-2 border-slate-200 p-3 pl-10 pr-12 rounded-xl outline-none text-sm font-black text-slate-900 tabular-nums focus:border-red-700 focus:bg-white"
                                            />
                                            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">mins</span>
                                        </div>
                                    </div>
                                </div>
                            </section>

                            {/* Section 4: Operational Notes */}
                            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                                <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 block mb-2">
                                    Operational Dispatch Notes & Restrictions
                                </label>
                                <textarea
                                    rows={2}
                                    value={deliveryDraft.notes || ''}
                                    onChange={e => setDeliveryDraft({ ...deliveryDraft, notes: e.target.value })}
                                    placeholder="Enter branch-specific delivery instructions, road restrictions, or bridge transit notes..."
                                    className="w-full bg-slate-50 border-2 border-slate-200 p-3.5 rounded-xl outline-none text-xs font-medium focus:border-red-700 focus:bg-white focus:ring-4 focus:ring-red-700/10 transition-all resize-none"
                                />
                            </section>
                        </div>

                        {/* Modal Footer */}
                        <div className="shrink-0 border-t border-slate-200/60 bg-slate-50/80 p-5 sm:p-6 flex items-center justify-end gap-3">
                            <button
                                type="button"
                                onClick={() => {
                                    setIsDeliveryModalOpen(false);
                                    setEditingDeliveryBranch(null);
                                    setDeliveryDraft(null);
                                }}
                                className="px-5 py-3 rounded-xl border border-slate-200 bg-white text-slate-700 font-bold text-xs hover:bg-slate-100 transition-colors"
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                disabled={isSavingDeliveryProfile}
                                onClick={handleSaveDeliveryProfile}
                                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-indigo-600 text-white font-black text-xs uppercase tracking-wider hover:bg-indigo-700 transition-all shadow-md shadow-indigo-600/20 disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                <Save size={16} />
                                <span>{isSavingDeliveryProfile ? 'Saving Profile...' : 'Save Delivery Profile'}</span>
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Branch Modal */}
            {isBranchModalOpen && (
                <div
                    className="fixed inset-0 bg-slate-950/40 backdrop-blur-md z-[100] flex items-center justify-center p-4 sm:p-6"
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="branch-modal-title"
                    aria-describedby="branch-modal-description"
                >
                    <div className="flex max-h-[calc(100vh-3rem)] w-full max-w-6xl flex-col overflow-hidden rounded-3xl border border-white/20 bg-white/95 shadow-2xl backdrop-blur-xl animate-in zoom-in-95 duration-300">
                        <span id="branch-modal-description" className="sr-only">Configuration form for operational pharmacy branches.</span>
                        <div className="shrink-0 border-b border-slate-200/50 bg-slate-50/50 p-5 sm:p-6">
                            <div className="flex items-start justify-between gap-4">
                            <div className="min-w-0">
                                <h3 id="branch-modal-title" className="text-2xl font-black text-slate-950 uppercase tracking-tight">Branch Configuration</h3>
                                <p className="text-[11px] font-black text-indigo-700 uppercase tracking-[0.2em] mt-1">Operational Pharmacy Details</p>
                            </div>
                            <button onClick={() => setIsBranchModalOpen(false)} className="group flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white shadow-sm transition-all hover:border-indigo-200/40 hover:bg-indigo-600/5 active:scale-95"><X size={20} className="text-slate-500 group-hover:text-indigo-700" /></button>
                            </div>
                        </div>
                        <div className="custom-scrollbar flex-1 overflow-y-auto p-5 sm:p-6">
                            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3 xl:gap-8">
                                <section className="lg:col-span-2 rounded-2xl border border-slate-200/70 bg-white p-5 sm:p-6 shadow-sm">
                                    <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-4 mb-5">
                                        <div className="min-w-0">
                                            <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">Section 1</p>
                                            <h4 className="text-base font-black uppercase tracking-tight text-slate-900 mt-0.5">Identity & Contacts</h4>
                                        </div>
                                    </div>
                                    <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                                        <div className="space-y-2">
                                            <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Branch Code</label>
                                            <input
                                                type="text"
                                                value={branchForm.code}
                                                onChange={e => setBranchForm({ ...branchForm, code: e.target.value.toUpperCase(), role: 'branch' })}
                                                className="w-full bg-slate-50/80 border-2 border-slate-200 p-3.5 rounded-xl outline-none text-sm font-bold focus:border-indigo-200/50 focus:bg-white focus:ring-4 focus:ring-indigo-500/10 transition-all"
                                                placeholder="e.g. T001"
                                            />
                                        </div>
                                        <div className="space-y-2">
                                            <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Display Name</label>
                                            <input
                                                type="text"
                                                value={branchForm.name}
                                                onChange={e => setBranchForm({ ...branchForm, name: e.target.value })}
                                                className="w-full bg-slate-50/80 border-2 border-slate-200 p-3.5 rounded-xl outline-none text-sm font-bold focus:border-indigo-200/50 focus:bg-white focus:ring-4 focus:ring-indigo-500/10 transition-all"
                                                placeholder="e.g. Tabarak Jerdab Branch"
                                            />
                                        </div>
                                        <div className="space-y-2 md:col-span-2">
                                            <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Branch Manager Name</label>
                                            <select
                                                value={selectedBranchManagerOptionValue}
                                                onChange={e => {
                                                    const selectedPharmacist = branchManagerOptions.find(pharmacist => pharmacist.id === e.target.value);
                                                    setBranchForm({ ...branchForm, branchManagerName: selectedPharmacist?.name || '' });
                                                }}
                                                disabled={branchManagerOptions.length === 0}
                                                className="w-full bg-slate-50/80 border-2 border-slate-200 p-3.5 rounded-xl outline-none text-sm font-bold focus:border-indigo-200/50 focus:bg-white focus:ring-4 focus:ring-indigo-500/10 transition-all disabled:cursor-not-allowed disabled:opacity-50"
                                            >
                                                <option value="">{branchManagerOptions.length === 0 ? 'Register active pharmacists first' : 'Select registered pharmacist'}</option>
                                                {currentBranchManagerName && !selectedBranchManagerOption && (
                                                    <option value={currentBranchManagerName}>
                                                        Current: {currentBranchManagerName} (not in active registered pharmacists)
                                                    </option>
                                                )}
                                                {branchManagerOptions.map(pharmacist => {
                                                    const isAssignedToBranch = selectedBranchAssignedPharmacistIds.has(pharmacist.id);
                                                    return (
                                                        <option key={pharmacist.id} value={pharmacist.id}>
                                                            {pharmacist.code ? `${pharmacist.code} - ` : ''}{pharmacist.name}{isAssignedToBranch ? ' - assigned to this branch' : ''}
                                                        </option>
                                                    );
                                                })}
                                            </select>
                                            <p className="text-[10px] font-bold text-slate-400 mt-1">
                                                {branchManagerOptions.length === 0
                                                    ? 'Add active pharmacist profiles before assigning a branch manager.'
                                                    : `${assignedBranchManagerOptionCount} assigned pharmacist${assignedBranchManagerOptionCount === 1 ? '' : 's'} listed first for this branch.`}
                                            </p>
                                        </div>
                                        <div className="space-y-2">
                                            <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Support WhatsApp Number</label>
                                            <input
                                                type="text"
                                                value={branchForm.whatsappNumber}
                                                onChange={e => setBranchForm({ ...branchForm, whatsappNumber: e.target.value })}
                                                className="w-full bg-slate-50/80 border-2 border-slate-200 p-3.5 rounded-xl outline-none text-sm font-bold focus:border-indigo-200/50 focus:bg-white focus:ring-4 focus:ring-indigo-500/10 transition-all"
                                                placeholder="+973 1234 5678"
                                            />
                                        </div>
                                        <div className="space-y-2">
                                            <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest">NHRA Lic No.</label>
                                            <input
                                                type="text"
                                                value={branchForm.nhraLicenseNo || ''}
                                                onChange={e => setBranchForm({ ...branchForm, nhraLicenseNo: e.target.value })}
                                                className="w-full bg-slate-50/80 border-2 border-slate-200 p-3.5 rounded-xl outline-none text-sm font-bold focus:border-indigo-200/50 focus:bg-white focus:ring-4 focus:ring-indigo-500/10 transition-all"
                                                placeholder="Branch NHRA license"
                                            />
                                        </div>
                                        {(() => {
                                            const autoAssignedCr = getAutoAssignedCrForBranch(branchForm.id, branchForm.name, branchForm.code);
                                            const effectiveCrNumber = autoAssignedCr ? autoAssignedCr.cr_number : (branchForm.crNumber || '');

                                            return (
                                                <div className="space-y-2 md:col-span-2">
                                                    <div className="flex items-center justify-between">
                                                        <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest">CR Number (Commercial Registration)</label>
                                                        {autoAssignedCr && (
                                                            <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                                                                <CheckCircle2 size={12} /> Auto Assigned
                                                            </span>
                                                        )}
                                                    </div>

                                                    {autoAssignedCr ? (
                                                        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 flex items-center justify-between">
                                                            <div className="flex items-center gap-3">
                                                                <div className="w-9 h-9 rounded-lg bg-emerald-600 text-white flex items-center justify-center font-bold">
                                                                    <Building2 size={18} />
                                                                </div>
                                                                <div>
                                                                    <span className="text-[10px] font-black uppercase tracking-wider text-emerald-700 block">Linked Legal Registration</span>
                                                                    <p className="text-xs font-black text-slate-900">{autoAssignedCr.cr_name}</p>
                                                                </div>
                                                            </div>
                                                            <div className="text-right">
                                                                <span className="text-[10px] text-slate-400 font-bold uppercase block">CR Code</span>
                                                                <span className="font-mono text-sm font-black text-emerald-800">{autoAssignedCr.cr_number}</span>
                                                            </div>
                                                        </div>
                                                    ) : (
                                                        <input
                                                            type="text"
                                                            value={effectiveCrNumber}
                                                            onChange={e => setBranchForm({ ...branchForm, crNumber: e.target.value })}
                                                            className="w-full bg-slate-50/80 border-2 border-slate-200 p-3.5 rounded-xl outline-none text-sm font-bold focus:border-indigo-200/50 focus:bg-white focus:ring-4 focus:ring-indigo-500/10 transition-all"
                                                            placeholder="Branch commercial registration (or link from Registered CRs)"
                                                        />
                                                    )}
                                                </div>
                                            );
                                        })()}
                                        <div className="space-y-4 rounded-2xl border-2 border-indigo-200/15 bg-indigo-600/[0.02] p-5 md:col-span-2 mt-2">
                                            <div className="flex items-start gap-4">
                                                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-indigo-600/10 text-indigo-700 shadow-sm">
                                                    <MapPinned size={20} />
                                                </div>
                                                <div className="min-w-0">
                                                    <p className="text-[11px] font-black uppercase tracking-[0.15em] text-indigo-700">Branch GPS & Shift Radius</p>
                                                    <p className="mt-1 text-xs font-semibold leading-5 text-slate-500">
                                                        Linked directly to the branch database record. Driver Mobile uses this radius to enable Start Shift near the selected branch.
                                                    </p>
                                                </div>
                                            </div>
                                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                                                <div className="space-y-2">
                                                    <label className="text-[10px] font-black text-indigo-700/70 uppercase tracking-widest">Latitude</label>
                                                    <input
                                                        type="number"
                                                        step="0.0000001"
                                                        min="-90"
                                                        max="90"
                                                        value={branchForm.lat ?? ''}
                                                        onChange={e => setBranchForm({ ...branchForm, lat: parseOptionalCoordinate(e.target.value) })}
                                                        className="w-full bg-white border-2 border-indigo-200/20 p-3 rounded-xl outline-none text-sm font-bold tabular-nums focus:border-indigo-200/50 focus:ring-4 focus:ring-indigo-500/10 transition-all"
                                                        placeholder="26.2112862"
                                                    />
                                                </div>
                                                <div className="space-y-2">
                                                    <label className="text-[10px] font-black text-indigo-700/70 uppercase tracking-widest">Longitude</label>
                                                    <input
                                                        type="number"
                                                        step="0.0000001"
                                                        min="-180"
                                                        max="180"
                                                        value={branchForm.lng ?? ''}
                                                        onChange={e => setBranchForm({ ...branchForm, lng: parseOptionalCoordinate(e.target.value) })}
                                                        className="w-full bg-white border-2 border-indigo-200/20 p-3 rounded-xl outline-none text-sm font-bold tabular-nums focus:border-indigo-200/50 focus:ring-4 focus:ring-indigo-500/10 transition-all"
                                                        placeholder="50.5775068"
                                                    />
                                                </div>
                                                <div className="space-y-2">
                                                    <label className="text-[10px] font-black text-indigo-700/70 uppercase tracking-widest">Start Shift Radius</label>
                                                    <div className="relative">
                                                        <input
                                                            type="number"
                                                            step="1"
                                                            min="10"
                                                            max="1000"
                                                            value={branchForm.dutyRadiusM ?? ''}
                                                            onChange={e => setBranchForm({ ...branchForm, dutyRadiusM: parseOptionalRadius(e.target.value) })}
                                                            className="w-full bg-white border-2 border-indigo-200/20 p-3 pr-12 rounded-xl outline-none text-sm font-bold tabular-nums focus:border-indigo-200/50 focus:ring-4 focus:ring-indigo-500/10 transition-all"
                                                            placeholder="50"
                                                        />
                                                        <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-[10px] font-black uppercase tracking-widest text-indigo-700/50">m</span>
                                                    </div>
                                                </div>
                                            </div>
                                            <p className="rounded-xl border border-indigo-200/10 bg-white/50 px-4 py-2.5 text-[11px] font-bold leading-5 text-slate-500">
                                                Leave Latitude and Longitude empty only if this branch should not be used for GPS-based features. Radius accepts 10–1000 meters.
                                            </p>
                                        </div>
                                    </div>
                                </section>

                                <section className="lg:col-span-1 flex flex-col gap-5 rounded-2xl border border-slate-200/70 bg-slate-50/50 p-5 sm:p-6 shadow-sm">
                                    <div className="border-b border-slate-200 pb-4">
                                        <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">Section 2</p>
                                        <h4 className="text-base font-black uppercase tracking-tight text-slate-900 mt-0.5">Module Capabilities</h4>
                                    </div>
                                    <div className="flex-1 space-y-4">
                                        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition-all hover:border-amber-200 hover:shadow-md hover:shadow-amber-100/50">
                                            <div className="flex items-center justify-between gap-4">
                                                <div className="flex min-w-0 items-center gap-4">
                                                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-amber-50">
                                                        <Zap size={20} className="text-amber-500" />
                                                    </div>
                                                    <div className="min-w-0">
                                                        <span className="block text-xs font-black uppercase tracking-widest text-slate-900">Spin & Win</span>
                                                        <p className="text-[9px] text-slate-400 font-bold uppercase tracking-wider mt-1">Toggle incentive module</p>
                                                    </div>
                                                </div>
                                                <label className="relative inline-flex cursor-pointer items-center shrink-0">
                                                    <input type="checkbox" checked={branchForm.isSpinEnabled} onChange={e => setBranchForm({ ...branchForm, isSpinEnabled: e.target.checked })} className="sr-only peer" />
                                                    <div className="h-7 w-12 rounded-full bg-slate-200 peer peer-checked:bg-indigo-600 peer-focus:outline-none after:absolute after:left-[2px] after:top-[2px] after:h-6 after:w-6 after:rounded-full after:border after:border-slate-300 after:bg-white after:transition-all after:content-[''] peer-checked:after:translate-x-full peer-checked:after:border-white"></div>
                                                </label>
                                            </div>
                                        </div>

                                        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition-all hover:border-blue-200 hover:shadow-md hover:shadow-blue-100/50">
                                            <div className="flex items-center justify-between gap-4">
                                                <div className="flex min-w-0 items-center gap-4">
                                                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-blue-50">
                                                        <ShoppingCart size={20} className="text-blue-500" />
                                                    </div>
                                                    <div className="min-w-0">
                                                        <span className="block text-xs font-black uppercase tracking-widest text-slate-900">Items Entry</span>
                                                        <p className="text-[9px] text-slate-400 font-bold uppercase tracking-wider mt-1">Toggle POS item logging</p>
                                                    </div>
                                                </div>
                                                <label className="relative inline-flex cursor-pointer items-center shrink-0">
                                                    <input type="checkbox" checked={branchForm.isItemsEntryEnabled} onChange={e => setBranchForm({ ...branchForm, isItemsEntryEnabled: e.target.checked })} className="sr-only peer" />
                                                    <div className="h-7 w-12 rounded-full bg-slate-200 peer peer-checked:bg-indigo-600 peer-focus:outline-none after:absolute after:left-[2px] after:top-[2px] after:h-6 after:w-6 after:rounded-full after:border after:border-slate-300 after:bg-white after:transition-all after:content-[''] peer-checked:after:translate-x-full peer-checked:after:border-white"></div>
                                                </label>
                                            </div>
                                        </div>

                                        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition-all hover:border-emerald-200 hover:shadow-md hover:shadow-emerald-100/50">
                                            <div className="flex items-center justify-between gap-4">
                                                <div className="flex min-w-0 items-center gap-4">
                                                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-emerald-50">
                                                        <Activity size={20} className="text-emerald-500" />
                                                    </div>
                                                    <div className="min-w-0">
                                                        <span className="block text-xs font-black uppercase tracking-widest text-slate-900">Dashboard</span>
                                                        <p className="text-[9px] text-slate-400 font-bold uppercase tracking-wider mt-1">Toggle KPI Analytics</p>
                                                    </div>
                                                </div>
                                                <label className="relative inline-flex cursor-pointer items-center shrink-0">
                                                    <input type="checkbox" checked={branchForm.isKPIDashboardEnabled} onChange={e => setBranchForm({ ...branchForm, isKPIDashboardEnabled: e.target.checked })} className="sr-only peer" />
                                                    <div className="h-7 w-12 rounded-full bg-slate-200 peer peer-checked:bg-indigo-600 peer-focus:outline-none after:absolute after:left-[2px] after:top-[2px] after:h-6 after:w-6 after:rounded-full after:border after:border-slate-300 after:bg-white after:transition-all after:content-[''] peer-checked:after:translate-x-full peer-checked:after:border-white"></div>
                                                </label>
                                            </div>
                                        </div>
                                    </div>
                                </section>
                            </div>
                        </div>
                        <div className="shrink-0 border-t border-slate-200/50 bg-slate-50/80 p-5 sm:p-6 flex gap-4">
                            <button onClick={handleSaveBranch} className="btn-primary flex-1 py-4 text-xs font-black uppercase tracking-[0.2em] shadow-lg shadow-indigo-500/30"><Save size={20} className="mr-2" /> Save Branch Configuration</button>
                        </div>
                    </div>
                </div>
            )}

            {/* Pharmacist / Personnel Modal */}
            {isPharModalOpen && (
                <div
                    className="fixed inset-0 bg-slate-950/50 backdrop-blur-sm z-[100] flex items-center justify-center p-4 sm:p-6"
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="pharmacist-modal-title"
                    aria-describedby="pharmacist-modal-description"
                >
                    <div className="bg-white w-full max-w-4xl rounded-3xl shadow-2xl border border-slate-200/80 overflow-hidden animate-in zoom-in-95 duration-300 max-h-[calc(100vh-3rem)] flex flex-col">
                        <span id="pharmacist-modal-description" className="sr-only">Form to manage personnel profiles and specialist credentials.</span>
                        <div className="p-6 border-b border-slate-200/70 flex items-center justify-between bg-slate-50/70 shrink-0">
                            <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-xl bg-indigo-600/10 text-indigo-700 flex items-center justify-center">
                                    <UserCheck size={20} />
                                </div>
                                <div>
                                    <h3 id="pharmacist-modal-title" className="text-xl font-black text-slate-900 uppercase tracking-tight">Personnel Profile</h3>
                                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mt-0.5">Manage Specialist Credentials & Branch Allocations</p>
                                </div>
                            </div>
                            <button onClick={() => setIsPharModalOpen(false)} className="w-9 h-9 bg-white border border-slate-200 hover:bg-slate-100 rounded-xl flex items-center justify-center transition-colors"><X size={18} /></button>
                        </div>
                        <div className="p-6 space-y-5 overflow-y-auto flex-1 custom-scrollbar">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Pharmacist Code</label>
                                    <div className="relative">
                                        <Hash className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-indigo-700" />
                                        <input
                                            type="text"
                                            maxLength={32}
                                            value={pharForm.code}
                                            onChange={e => setPharForm({ ...pharForm, code: e.target.value.trim().toUpperCase() })}
                                            placeholder="P001"
                                            className="w-full bg-slate-50 border border-slate-200 p-3 pl-10 rounded-xl outline-none text-sm focus:border-indigo-200/40 focus:ring-2 focus:ring-indigo-500/10 transition-all font-black uppercase"
                                        />
                                    </div>
                                </div>
                                <div className="space-y-2">
                                    <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Official Full Name</label>
                                    <input
                                        type="text"
                                        value={pharForm.name}
                                        onChange={e => setPharForm({ ...pharForm, name: e.target.value })}
                                        placeholder="e.g. Dr. Ahmed Elkholy"
                                        className="w-full bg-slate-50 border border-slate-200 p-3 rounded-xl outline-none text-sm focus:border-indigo-200/40 focus:ring-2 focus:ring-indigo-500/10 transition-all font-black uppercase"
                                    />
                                </div>
                            </div>

                            <div className="space-y-2">
                                <div className="flex items-center justify-between">
                                    <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Branch Assignments (Multi-Select)</label>
                                    <span className="text-[10px] font-bold text-slate-400">
                                        {pharForm.branchIds?.length || 0} branches selected
                                    </span>
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-60 overflow-y-auto custom-scrollbar p-3 bg-slate-50 rounded-2xl border border-slate-200">
                                    {branches.filter(b => b.role === 'branch').map(b => {
                                        const isSelected = pharForm.branchIds?.includes(b.id);
                                        return (
                                            <button
                                                key={b.id}
                                                type="button"
                                                onClick={() => {
                                                    const current = pharForm.branchIds || [];
                                                    const next = current.includes(b.id) ? current.filter(id => id !== b.id) : [...current, b.id];
                                                    setPharForm({ ...pharForm, branchIds: next });
                                                }}
                                                className={`p-3 rounded-xl text-left transition-all border flex items-center justify-between gap-2 ${
                                                    isSelected
                                                        ? 'bg-red-700 text-white border-red-700 shadow-sm'
                                                        : 'bg-white text-slate-700 border-slate-200 hover:border-red-300 hover:bg-slate-50'
                                                }`}
                                            >
                                                <div className="min-w-0">
                                                    <span className={`text-[10px] font-black uppercase tracking-wider block ${isSelected ? 'text-red-200' : 'text-slate-400'}`}>
                                                        {b.code}
                                                    </span>
                                                    <span className="text-xs font-bold truncate block">{b.name}</span>
                                                </div>
                                                {isSelected && <CheckCircle2 size={16} className="text-white shrink-0" />}
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>

                            <div className="flex items-center justify-between p-4 bg-slate-50 rounded-2xl border border-slate-200">
                                <div>
                                    <p className="text-xs font-black uppercase tracking-wider text-slate-900">Active Duty Status</p>
                                    <p className="text-[10px] font-semibold text-slate-400">Enable profile for branch scheduling and login permissions</p>
                                </div>
                                <input
                                    type="checkbox"
                                    checked={pharForm.isActive}
                                    onChange={e => setPharForm({ ...pharForm, isActive: e.target.checked })}
                                    className="w-5 h-5 accent-indigo-600 rounded cursor-pointer"
                                />
                            </div>
                        </div>
                        <div className="p-6 bg-slate-50/70 border-t border-slate-200/70 flex gap-3 shrink-0">
                            <button
                                type="button"
                                onClick={() => setIsPharModalOpen(false)}
                                className="px-5 py-3 rounded-xl border border-slate-200 bg-white text-slate-700 font-bold text-xs hover:bg-slate-100 transition-colors"
                            >
                                Cancel
                            </button>
                            <button onClick={handleSavePharmacist} className="btn-primary flex-1 text-xs uppercase tracking-widest py-3">
                                <Save size={18} /> Update Specialist Credentials
                            </button>
                        </div>
                    </div>
                </div>
            )}

            <style>{`
                .custom-scrollbar::-webkit-scrollbar { width: 4px; } 
                .custom-scrollbar::-webkit-scrollbar-thumb { background: rgba(0,0,0,0.1); border-radius: 10px; }
            `}</style>
        </div>
    );
};
