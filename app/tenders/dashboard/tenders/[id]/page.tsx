'use client';

import { useParams } from 'next/navigation';
import { ControlRoom } from '../../../_components/control-room';

export default function ControlRoomPage() {
  const params = useParams<{ id: string }>();
  return <ControlRoom id={params.id} />;
}
