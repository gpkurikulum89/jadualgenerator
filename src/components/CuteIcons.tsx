import React from 'react';
import { SubjectIconKey } from '../types/timetable';

export const CuteSchoolMascotIcon: React.FC<{ className?: string }> = ({
  className = 'w-8 h-8',
}) => (
  <svg
    viewBox="0 0 40 40"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={`cute-icon-btn ${className}`}
    aria-hidden="true"
  >
    <rect x="4" y="6" width="32" height="30" rx="8" fill="#2563EB" />
    <rect x="7" y="13" width="26" height="20" rx="5" fill="#EFF6FF" />
    <rect x="11" y="3" width="4" height="7" rx="2" fill="#1E40AF" />
    <rect x="25" y="3" width="4" height="7" rx="2" fill="#1E40AF" />
    {/* Cute eyes */}
    <circle cx="15.5" cy="21.5" r="2" fill="#1E293B" />
    <circle cx="24.5" cy="21.5" r="2" fill="#1E293B" />
    <circle cx="16.1" cy="20.9" r="0.6" fill="#FFFFFF" />
    <circle cx="25.1" cy="20.9" r="0.6" fill="#FFFFFF" />
    {/* Cute blush & smile */}
    <ellipse cx="12.5" cy="24" rx="1.8" ry="1" fill="#FCA5A5" />
    <ellipse cx="27.5" cy="24" rx="1.8" ry="1" fill="#FCA5A5" />
    <path
      d="M17.5 25.5C18.3 26.8 21.7 26.8 22.5 25.5"
      stroke="#1E293B"
      strokeWidth="1.6"
      strokeLinecap="round"
    />
  </svg>
);

export const CutePanelIcon: React.FC<{
  kind:
    | 'tetapan'
    | 'guru'
    | 'kelas'
    | 'subjek'
    | 'pemetaan'
    | 'jadual-induk'
    | 'jadual-kelas'
    | 'jadual-guru'
    | 'e-relief';
  active?: boolean;
}> = ({ kind, active = false }) => {
  const bg = active ? '#DBEAFE' : '#F1F5F9';
  const stroke = active ? '#1D4ED8' : '#475569';

  switch (kind) {
    case 'tetapan':
      return (
        <svg viewBox="0 0 32 32" className="w-7 h-7 cute-icon-btn shrink-0" fill="none">
          <rect x="2" y="2" width="28" height="28" rx="8" fill={bg} />
          <path
            d="M16 7L24 12V23H8V12L16 7Z"
            fill="#FFFFFF"
            stroke={stroke}
            strokeWidth="1.7"
            strokeLinejoin="round"
          />
          <rect x="13.5" y="16.5" width="5" height="6.5" rx="1" fill="#93C5FD" stroke={stroke} strokeWidth="1.4" />
          <circle cx="16" cy="12.5" r="1.4" fill="#F59E0B" />
        </svg>
      );
    case 'guru':
      return (
        <svg viewBox="0 0 32 32" className="w-7 h-7 cute-icon-btn shrink-0" fill="none">
          <rect x="2" y="2" width="28" height="28" rx="8" fill={bg} />
          <circle cx="16" cy="12.5" r="4.2" fill="#FDE68A" stroke={stroke} strokeWidth="1.6" />
          <path
            d="M9.5 24C9.5 20.4 12.4 18 16 18C19.6 18 22.5 20.4 22.5 24"
            fill="#BFDBFE"
            stroke={stroke}
            strokeWidth="1.6"
            strokeLinecap="round"
          />
          <circle cx="14.7" cy="12.2" r="0.7" fill={stroke} />
          <circle cx="17.3" cy="12.2" r="0.7" fill={stroke} />
        </svg>
      );
    case 'kelas':
      return (
        <svg viewBox="0 0 32 32" className="w-7 h-7 cute-icon-btn shrink-0" fill="none">
          <rect x="2" y="2" width="28" height="28" rx="8" fill={bg} />
          <rect x="7.5" y="9" width="17" height="11" rx="2" fill="#ECFDF5" stroke={stroke} strokeWidth="1.6" />
          <path d="M12 23.5H20" stroke={stroke} strokeWidth="1.7" strokeLinecap="round" />
          <path d="M16 20V23.5" stroke={stroke} strokeWidth="1.7" strokeLinecap="round" />
          <path d="M10.5 13H17.5M10.5 16H15" stroke="#10B981" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );
    case 'subjek':
      return (
        <svg viewBox="0 0 32 32" className="w-7 h-7 cute-icon-btn shrink-0" fill="none">
          <rect x="2" y="2" width="28" height="28" rx="8" fill={bg} />
          <path
            d="M8.5 9.5C8.5 8.4 9.4 7.5 10.5 7.5H22.5V22.5H10.5C9.4 22.5 8.5 23.4 8.5 24.5V9.5Z"
            fill="#FEF3C7"
            stroke={stroke}
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <path d="M8.5 22.5C8.5 21.4 9.4 20.5 10.5 20.5H22.5" stroke={stroke} strokeWidth="1.5" />
          <path d="M12.5 12H19M12.5 15.5H17.5" stroke="#D97706" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );
    case 'pemetaan':
      return (
        <svg viewBox="0 0 32 32" className="w-7 h-7 cute-icon-btn shrink-0" fill="none">
          <rect x="2" y="2" width="28" height="28" rx="8" fill={bg} />
          <rect x="7" y="8" width="7.5" height="6" rx="1.5" fill="#DBEAFE" stroke={stroke} strokeWidth="1.5" />
          <rect x="17.5" y="18" width="7.5" height="6" rx="1.5" fill="#E0E7FF" stroke={stroke} strokeWidth="1.5" />
          <path
            d="M14.5 11H18.5C19.8 11 21 12.2 21 13.5V18"
            stroke="#2563EB"
            strokeWidth="1.7"
            strokeLinecap="round"
          />
          <circle cx="10.5" cy="21" r="2.2" fill="#FDE68A" stroke={stroke} strokeWidth="1.4" />
        </svg>
      );
    case 'jadual-induk':
      return (
        <svg viewBox="0 0 32 32" className="w-7 h-7 cute-icon-btn shrink-0" fill="none">
          <rect x="2" y="2" width="28" height="28" rx="8" fill={bg} />
          <rect x="7" y="8" width="18" height="16" rx="2.5" fill="#FFFFFF" stroke={stroke} strokeWidth="1.6" />
          <path d="M7 13H25M13 8V24M19 13V24" stroke={stroke} strokeWidth="1.4" />
          <rect x="14.5" y="14.8" width="3" height="2.6" rx="0.6" fill="#3B82F6" />
          <rect x="20.5" y="19" width="3" height="2.6" rx="0.6" fill="#10B981" />
        </svg>
      );
    case 'jadual-kelas':
      return (
        <svg viewBox="0 0 32 32" className="w-7 h-7 cute-icon-btn shrink-0" fill="none">
          <rect x="2" y="2" width="28" height="28" rx="8" fill={bg} />
          <rect x="7.5" y="8.5" width="17" height="15" rx="2.5" fill="#FFFFFF" stroke={stroke} strokeWidth="1.6" />
          <path d="M7.5 13H24.5" stroke={stroke} strokeWidth="1.5" />
          <circle cx="11.5" cy="17" r="1.4" fill="#F59E0B" />
          <path d="M15 17H21M11 20.5H19" stroke={stroke} strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );
    case 'jadual-guru':
      return (
        <svg viewBox="0 0 32 32" className="w-7 h-7 cute-icon-btn shrink-0" fill="none">
          <rect x="2" y="2" width="28" height="28" rx="8" fill={bg} />
          <circle cx="16" cy="11.5" r="3.2" fill="#FDE68A" stroke={stroke} strokeWidth="1.5" />
          <rect x="8.5" y="16.5" width="15" height="7.5" rx="2" fill="#FFFFFF" stroke={stroke} strokeWidth="1.5" />
          <path d="M11.5 20.2H20.5" stroke="#0D9488" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );
    case 'e-relief':
      return (
        <svg viewBox="0 0 32 32" className="w-7 h-7 cute-icon-btn shrink-0" fill="none">
          <rect x="2" y="2" width="28" height="28" rx="8" fill={bg} />
          <circle cx="11.5" cy="12" r="3" fill="#FCA5A5" stroke={stroke} strokeWidth="1.5" />
          <circle cx="20.5" cy="12" r="3" fill="#86EFAC" stroke={stroke} strokeWidth="1.5" />
          <path d="M8.5 22.5C8.5 19.8 10.5 18 13.5 18" stroke={stroke} strokeWidth="1.5" strokeLinecap="round" />
          <path d="M18.5 18C21.5 18 23.5 19.8 23.5 22.5" stroke={stroke} strokeWidth="1.5" strokeLinecap="round" />
          <path d="M14 21H18.5M17 19L19 21L17 23" stroke="#D97706" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
  }
};

export const SUBJECT_ICON_OPTIONS: { key: SubjectIconKey; label: string }[] = [
  { key: 'book', label: 'Buku' },
  { key: 'calculator', label: 'Kira' },
  { key: 'flask', label: 'Sains' },
  { key: 'leaf', label: 'Alam' },
  { key: 'languages', label: 'Bahasa' },
  { key: 'globe', label: 'Dunia' },
  { key: 'laptop', label: 'Tekno' },
  { key: 'palette', label: 'Seni' },
  { key: 'music', label: 'Muzik' },
  { key: 'trophy', label: 'Sukan' },
  { key: 'heart', label: 'Nilai' },
  { key: 'compass', label: 'Kemahiran' },
];

export const CuteSubjectIcon: React.FC<{
  iconKey: SubjectIconKey;
  color?: string;
  size?: number;
}> = ({ iconKey, color = '#2563EB', size = 20 }) => {
  const s = size;
  switch (iconKey) {
    case 'book':
      return (
        <svg width={s} height={s} viewBox="0 0 24 24" fill="none" className="cute-icon-btn shrink-0">
          <path d="M4 5.5C4 4.1 5.1 3 6.5 3H19V19H6.5C5.1 19 4 19.9 4 21V5.5Z" fill={color} fillOpacity="0.18" stroke={color} strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M4 19C4 17.9 4.9 17 6 17H19" stroke={color} strokeWidth="1.8" />
          <path d="M8.5 7.5H15M8.5 11H13.5" stroke={color} strokeWidth="1.7" strokeLinecap="round" />
        </svg>
      );
    case 'calculator':
      return (
        <svg width={s} height={s} viewBox="0 0 24 24" fill="none" className="cute-icon-btn shrink-0">
          <rect x="5" y="3" width="14" height="18" rx="3" fill={color} fillOpacity="0.18" stroke={color} strokeWidth="1.8" />
          <rect x="8" y="6" width="8" height="3.5" rx="1" fill={color} fillOpacity="0.35" />
          <circle cx="9" cy="13" r="1" fill={color} />
          <circle cx="12" cy="13" r="1" fill={color} />
          <circle cx="15" cy="13" r="1" fill={color} />
          <circle cx="9" cy="16.5" r="1" fill={color} />
          <circle cx="12" cy="16.5" r="1" fill={color} />
          <circle cx="15" cy="16.5" r="1" fill={color} />
        </svg>
      );
    case 'flask':
      return (
        <svg width={s} height={s} viewBox="0 0 24 24" fill="none" className="cute-icon-btn shrink-0">
          <path d="M9 3H15M10 3V8.5L5.2 17.2C4.5 18.5 5.4 20 6.9 20H17.1C18.6 20 19.5 18.5 18.8 17.2L14 8.5V3" fill={color} fillOpacity="0.16" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M7.5 15H16.5" stroke={color} strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );
    case 'leaf':
      return (
        <svg width={s} height={s} viewBox="0 0 24 24" fill="none" className="cute-icon-btn shrink-0">
          <path d="M19 5C11 5 5 10 5 18C13 18 19 13 19 5Z" fill={color} fillOpacity="0.2" stroke={color} strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M5 19C8 15 11.5 12 15.5 9.5" stroke={color} strokeWidth="1.7" strokeLinecap="round" />
        </svg>
      );
    case 'languages':
      return (
        <svg width={s} height={s} viewBox="0 0 24 24" fill="none" className="cute-icon-btn shrink-0">
          <rect x="3.5" y="4.5" width="11" height="10" rx="2.5" fill={color} fillOpacity="0.18" stroke={color} strokeWidth="1.7" />
          <rect x="9.5" y="9.5" width="11" height="10" rx="2.5" fill="#FFFFFF" stroke={color} strokeWidth="1.7" />
          <path d="M13 16.5L15 12.5L17 16.5M13.6 15.4H16.4" stroke={color} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'globe':
      return (
        <svg width={s} height={s} viewBox="0 0 24 24" fill="none" className="cute-icon-btn shrink-0">
          <circle cx="12" cy="12" r="8.5" fill={color} fillOpacity="0.15" stroke={color} strokeWidth="1.8" />
          <ellipse cx="12" cy="12" rx="3.8" ry="8.5" stroke={color} strokeWidth="1.5" />
          <path d="M4 12H20" stroke={color} strokeWidth="1.5" />
        </svg>
      );
    case 'laptop':
      return (
        <svg width={s} height={s} viewBox="0 0 24 24" fill="none" className="cute-icon-btn shrink-0">
          <rect x="4.5" y="5" width="15" height="10.5" rx="2" fill={color} fillOpacity="0.16" stroke={color} strokeWidth="1.8" />
          <path d="M2.5 18.5H21.5" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
          <path d="M9.5 10.2L11.5 12L14.5 9" stroke={color} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'palette':
      return (
        <svg width={s} height={s} viewBox="0 0 24 24" fill="none" className="cute-icon-btn shrink-0">
          <path d="M12 3.5C7 3.5 3.5 7.2 3.5 12C3.5 16.5 6.8 19.5 10.5 19.5C11.6 19.5 12.2 18.7 12.2 17.8C12.2 16.9 12.8 16.2 13.7 16.2H15.5C18.3 16.2 20.5 14 20.5 11.2C20.5 6.8 16.8 3.5 12 3.5Z" fill={color} fillOpacity="0.18" stroke={color} strokeWidth="1.8" />
          <circle cx="8" cy="10.5" r="1.2" fill={color} />
          <circle cx="11.5" cy="7.5" r="1.2" fill={color} />
          <circle cx="15.5" cy="9.5" r="1.2" fill={color} />
        </svg>
      );
    case 'music':
      return (
        <svg width={s} height={s} viewBox="0 0 24 24" fill="none" className="cute-icon-btn shrink-0">
          <path d="M9 17.5V6.5L19 4.5V15.5" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="7" cy="17.5" r="2.5" fill={color} fillOpacity="0.25" stroke={color} strokeWidth="1.7" />
          <circle cx="17" cy="15.5" r="2.5" fill={color} fillOpacity="0.25" stroke={color} strokeWidth="1.7" />
        </svg>
      );
    case 'trophy':
      return (
        <svg width={s} height={s} viewBox="0 0 24 24" fill="none" className="cute-icon-btn shrink-0">
          <path d="M7 4.5H17V10C17 12.8 14.8 15 12 15C9.2 15 7 12.8 7 10V4.5Z" fill={color} fillOpacity="0.2" stroke={color} strokeWidth="1.8" />
          <path d="M7 6.5H4.5C4.5 9.2 5.5 10.5 7 10.5M17 6.5H19.5C19.5 9.2 18.5 10.5 17 10.5" stroke={color} strokeWidth="1.6" strokeLinecap="round" />
          <path d="M12 15V19M8.5 19.5H15.5" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
    case 'heart':
      return (
        <svg width={s} height={s} viewBox="0 0 24 24" fill="none" className="cute-icon-btn shrink-0">
          <path d="M12 19.5C12 19.5 4.5 14.6 4.5 9.2C4.5 6.6 6.5 4.8 8.9 4.8C10.4 4.8 11.4 5.6 12 6.6C12.6 5.6 13.6 4.8 15.1 4.8C17.5 4.8 19.5 6.6 19.5 9.2C19.5 14.6 12 19.5 12 19.5Z" fill={color} fillOpacity="0.2" stroke={color} strokeWidth="1.8" strokeLinejoin="round" />
        </svg>
      );
    case 'compass':
      return (
        <svg width={s} height={s} viewBox="0 0 24 24" fill="none" className="cute-icon-btn shrink-0">
          <circle cx="12" cy="12" r="8.5" fill={color} fillOpacity="0.16" stroke={color} strokeWidth="1.8" />
          <path d="M15 9L13.2 13.2L9 15L10.8 10.8L15 9Z" fill={color} fillOpacity="0.35" stroke={color} strokeWidth="1.5" strokeLinejoin="round" />
        </svg>
      );
  }
};
