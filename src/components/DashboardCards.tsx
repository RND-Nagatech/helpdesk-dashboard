import React from 'react';
import { MessageCircle, Clock, CheckSquare } from 'lucide-react';

interface Props {
  pending: number;
  inProgress: number;
  resolved: number;
  onSelectStatus: (filter: 'all' | 'pending' | 'in_progress' | 'resolved') => void;
}

export function DashboardCards({ pending, inProgress, resolved, onSelectStatus }: Props) {
  return (
    <div className="flex-1 p-8 flex items-center justify-center">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 w-full max-w-4xl">
        <div
          onClick={() => onSelectStatus('pending')}
          className="cursor-pointer bg-white p-6 rounded-xl shadow hover:shadow-lg transition-shadow">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-lg font-semibold">Menunggu</h3>
              <p className="text-sm text-gray-500 mt-1">Percakapan yang menunggu ditangani</p>
            </div>
            <div className="flex items-center gap-3">
              <div className="p-3 bg-amber-50 rounded-full text-amber-600">
                <Clock className="w-6 h-6" />
              </div>
              <div className="text-2xl font-bold">{pending}</div>
            </div>
          </div>
        </div>

        <div
          onClick={() => onSelectStatus('in_progress')}
          className="cursor-pointer bg-white p-6 rounded-xl shadow hover:shadow-lg transition-shadow">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-lg font-semibold">Diproses</h3>
              <p className="text-sm text-gray-500 mt-1">Percakapan yang sedang ditangani</p>
            </div>
            <div className="flex items-center gap-3">
              <div className="p-3 bg-blue-50 rounded-full text-blue-600">
                <MessageCircle className="w-6 h-6" />
              </div>
              <div className="text-2xl font-bold">{inProgress}</div>
            </div>
          </div>
        </div>

        <div
          onClick={() => onSelectStatus('resolved')}
          className="cursor-pointer bg-white p-6 rounded-xl shadow hover:shadow-lg transition-shadow">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-lg font-semibold">Selesai</h3>
              <p className="text-sm text-gray-500 mt-1">Percakapan yang sudah diselesaikan</p>
            </div>
            <div className="flex items-center gap-3">
              <div className="p-3 bg-green-50 rounded-full text-green-600">
                <CheckSquare className="w-6 h-6" />
              </div>
              <div className="text-2xl font-bold">{resolved}</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default DashboardCards;
