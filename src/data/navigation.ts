import {
  Compass,
  FilePlus2,
  Home,
  LayoutDashboard,
  ShieldCheck,
} from 'lucide-react';
import { SidebarNavItem } from '../components/layout/DashboardLayout';

export const CITIZEN_NAV_ITEMS: SidebarNavItem[] = [
  { label: 'Overview', to: '/citizen', icon: LayoutDashboard, end: true },
  { label: 'Report Issue', to: '/citizen/report', icon: FilePlus2 },
  { label: 'Explore Issues', to: '/citizen/explore', icon: Compass },
  { label: 'Admin Preview', to: '/admin', icon: ShieldCheck },
  { label: 'Public Home', to: '/', icon: Home, end: true },
];

export const ADMIN_NAV_ITEMS: SidebarNavItem[] = [
  { label: 'Overview', to: '/admin', icon: LayoutDashboard, end: true },
  { label: 'Explore Issues', to: '/citizen/explore', icon: Compass },
  { label: 'Report Issue', to: '/citizen/report', icon: FilePlus2 },
  { label: 'Citizen Portal', to: '/citizen', icon: ShieldCheck, end: true },
  { label: 'Public Home', to: '/', icon: Home, end: true },
];
