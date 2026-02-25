import { useEffect, useState } from 'react';

interface Question {
  _id: string;
  user_id: string;
  question: string;
  status: string;
  created_at: string;
}

export function QuestionList() {
  const [questions, setQuestions] = useState<Question[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    const fetchQuestions = async () => {
      setError('');
      try {
        const token = localStorage.getItem('helpdesk_auth_token');
        const res = await fetch('/api/questions', {
          headers: token ? { authorization: `Bearer ${token}` } : {},
        });
        if (!res.ok) throw new Error('Gagal mengambil data pertanyaan');
        const data = await res.json();
        if (!cancelled) setQuestions(data);
      } catch (e: any) {
        if (!cancelled) setError(e.message || 'Gagal mengambil data');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    fetchQuestions();
    const interval = setInterval(fetchQuestions, 3000); // polling setiap 3 detik
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, []);

  if (loading) return null;
  if (!loading && questions.length === 0) return null;

  return (
    <div>
      <h2 className="text-lg font-bold mb-4">Daftar Pertanyaan dari Chatbot</h2>
      <ul className="divide-y divide-gray-200">
        {questions.map((q) => (
          <li key={q._id} className="py-3">
            <div className="font-semibold">{q.question}</div>
            <div className="text-xs text-gray-500">User: {q.user_id} | Status: {q.status} | {new Date(q.created_at).toLocaleString('id-ID')}</div>
          </li>
        ))}
      </ul>
    </div>
  );
}
