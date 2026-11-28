'use client';

import { BuyerProfileForm, CapabilityForm } from '../../_components/capability-form';
import { useTm } from '../../_components/tm-provider';

export default function ProfilePage() {
  const tm = useTm();
  if (tm.role === 'manufacturer' || tm.role === 'contractor') return <CapabilityForm />;
  return <BuyerProfileForm />;
}
