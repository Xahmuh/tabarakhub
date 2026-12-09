import { MapPin } from 'lucide-react';

export function HrAddressFooter({ address }: { address: string }) {
  if (!address) return null;

  return (
    <p
      dir="ltr"
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '5px',
        margin: '12px 0 0',
        borderTop: '1px solid #94a3b8',
        paddingTop: '8px',
        font: '11px/1.35 Arial, sans-serif',
        color: '#334155',
        textAlign: 'center'
      }}
    >
      <MapPin size={12} strokeWidth={1.7} aria-hidden="true" style={{ flexShrink: 0 }} />
      <span>{address}</span>
    </p>
  );
}
