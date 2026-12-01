'use client';
import { Printer } from 'lucide-react';

export default function PrintButton() {
  return <button className="ghost no-print" onClick={() => window.print()}><Printer size={16} className="icon" /> Print</button>;
}
