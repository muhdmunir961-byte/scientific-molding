'use client';

/**
 * Quiz builder.
 *
 * Questions are edited as a small structured form rather than raw JSON: a
 * mistyped comma in a textarea would be stored as a broken quiz and only show
 * up when a member tried to sit it. The API still validates the same rules, so
 * a malformed payload can never reach the datastore from any client.
 */

import { useCallback, useEffect, useState } from 'react';

import { PORTAL_MODULES } from '@/lib/portal/modules';

interface Question {
  prompt: string;
  options: string[];
  answerIndex: number;
  explanation: string;
}

interface Quiz {
  id: string;
  slug: string;
  module_slug: string;
  title: string;
  description: string;
  pass_score: number;
  published: number;
  questions: Question[];
}

function emptyQuestion(): Question {
  return { prompt: '', options: ['', '', '', ''], answerIndex: 0, explanation: '' };
}

const EMPTY = {
  id: '',
  slug: '',
  moduleSlug: 'm1-fundamental',
  title: '',
  description: '',
  passScore: 70,
  published: true,
};

export default function QuizManager() {
  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [form, setForm] = useState({ ...EMPTY });
  const [questions, setQuestions] = useState<Question[]>([emptyQuestion()]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: string; text: string } | null>(null);

  const load = useCallback(async () => {
    const response = await fetch('/api/admin/portal/quizzes');
    const body = (await response.json()) as { ok?: boolean; quizzes?: Quiz[]; error?: string };
    if (!response.ok || !body.ok) {
      setNotice({ tone: 'error', text: body.error ?? 'Could not load quizzes.' });
      return;
    }
    setQuizzes(body.quizzes ?? []);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function edit(quiz: Quiz) {
    setForm({
      id: quiz.id,
      slug: quiz.slug,
      moduleSlug: quiz.module_slug,
      title: quiz.title,
      description: quiz.description,
      passScore: quiz.pass_score,
      published: Boolean(quiz.published),
    });
    setQuestions(quiz.questions.length ? quiz.questions : [emptyQuestion()]);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function reset() {
    setForm({ ...EMPTY });
    setQuestions([emptyQuestion()]);
  }

  function updateQuestion(index: number, patch: Partial<Question>) {
    setQuestions((current) => current.map((question, position) => (position === index ? { ...question, ...patch } : question)));
  }

  function updateOption(index: number, optionIndex: number, value: string) {
    setQuestions((current) =>
      current.map((question, position) => {
        if (position !== index) return question;
        const options = [...question.options];
        options[optionIndex] = value;
        return { ...question, options };
      }),
    );
  }

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setNotice(null);

    const cleanQuestions = questions.map((question) => ({
      ...question,
      options: question.options.map((option) => option.trim()).filter(Boolean),
    }));

    const response = await fetch('/api/admin/portal/quizzes', {
      method: form.id ? 'PATCH' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: form.id || undefined,
        slug: form.slug,
        moduleSlug: form.moduleSlug,
        title: form.title,
        description: form.description,
        passScore: Number(form.passScore),
        published: form.published,
        questions: cleanQuestions,
      }),
    });
    const body = (await response.json()) as { ok?: boolean; error?: string };

    if (!response.ok || !body.ok) {
      setNotice({ tone: 'error', text: body.error ?? 'The quiz was not saved.' });
      setBusy(false);
      return;
    }

    setNotice({ tone: 'ok', text: form.id ? 'Quiz updated.' : 'Quiz created.' });
    setBusy(false);
    reset();
    await load();
  }

  async function remove(quiz: Quiz) {
    if (!window.confirm(`Delete "${quiz.title}" with its questions and attempts?`)) return;
    await fetch(`/api/admin/portal/quizzes?id=${encodeURIComponent(quiz.id)}`, { method: 'DELETE' });
    await load();
  }

  return (
    <>
      {notice && <p className="ap-note" data-tone={notice.tone} role="status">{notice.text}</p>}

      <form className="admin-card" onSubmit={save} style={{ marginBottom: 22 }}>
        <h2 className="admin-card-title">{form.id ? 'Edit quiz' : 'New quiz'}</h2>
        {form.id && <p className="admin-card-desc">Editing an existing quiz replaces its question set.</p>}

        <div className="ap-form-grid" style={{ marginTop: 14 }}>
          <div>
            <label className="admin-label" htmlFor="quiz-title">Title</label>
            <input id="quiz-title" className="admin-input" required value={form.title}
              onChange={(event) => setForm({ ...form, title: event.target.value })} />
          </div>
          <div>
            <label className="admin-label" htmlFor="quiz-slug">Slug</label>
            <input id="quiz-slug" className="admin-input" required disabled={Boolean(form.id)}
              value={form.slug} placeholder="m1-fundamental-quiz"
              onChange={(event) => setForm({ ...form, slug: event.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-') })} />
          </div>
          <div>
            <label className="admin-label" htmlFor="quiz-module">Module</label>
            <select id="quiz-module" className="admin-input" value={form.moduleSlug}
              onChange={(event) => setForm({ ...form, moduleSlug: event.target.value })}>
              {PORTAL_MODULES.map((module) => (
                <option key={module.slug} value={module.slug}>{module.title}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="admin-label" htmlFor="quiz-pass">Pass mark (%)</label>
            <input id="quiz-pass" className="admin-input" type="number" min={0} max={100} value={form.passScore}
              onChange={(event) => setForm({ ...form, passScore: Number(event.target.value) })} />
          </div>
          <div className="ap-full">
            <label className="admin-label" htmlFor="quiz-description">Description</label>
            <textarea id="quiz-description" className="admin-textarea" value={form.description}
              onChange={(event) => setForm({ ...form, description: event.target.value })} />
          </div>
          <div>
            <label className="admin-label" htmlFor="quiz-published">Status</label>
            <select id="quiz-published" className="admin-input" value={form.published ? 'yes' : 'no'}
              onChange={(event) => setForm({ ...form, published: event.target.value === 'yes' })}>
              <option value="yes">Published</option>
              <option value="no">Draft</option>
            </select>
          </div>
        </div>

        <h3 style={{ fontSize: '0.875rem', margin: '22px 0 10px' }}>Questions</h3>

        <div style={{ display: 'grid', gap: 14 }}>
          {questions.map((question, index) => (
            <div key={index} className="admin-card" style={{ boxShadow: 'none' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
                <strong style={{ fontSize: '0.8125rem' }}>Question {index + 1}</strong>
                <button
                  type="button"
                  className="ap-button"
                  data-variant="danger"
                  style={{ marginLeft: 'auto' }}
                  onClick={() => setQuestions((current) => current.filter((_, position) => position !== index))}
                  disabled={questions.length === 1}
                >
                  Remove
                </button>
              </div>

              <label className="admin-label" htmlFor={`q-${index}`}>Prompt</label>
              <input
                id={`q-${index}`}
                className="admin-input"
                value={question.prompt}
                onChange={(event) => updateQuestion(index, { prompt: event.target.value })}
                placeholder="What does the cushion tell you about the process?"
              />

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10, marginTop: 10 }}>
                {question.options.map((option, optionIndex) => (
                  <label key={optionIndex} style={{ fontSize: '0.75rem' }}>
                    <span className="admin-muted">Option {optionIndex + 1}</span>
                    <input
                      className="admin-input"
                      value={option}
                      onChange={(event) => updateOption(index, optionIndex, event.target.value)}
                      style={{ marginTop: 4 }}
                    />
                  </label>
                ))}
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '160px 1fr', gap: 10, marginTop: 10 }}>
                <label style={{ fontSize: '0.75rem' }}>
                  <span className="admin-muted">Correct answer</span>
                  <select
                    className="admin-input"
                    value={question.answerIndex}
                    onChange={(event) => updateQuestion(index, { answerIndex: Number(event.target.value) })}
                    style={{ marginTop: 4 }}
                  >
                    {question.options.map((_, optionIndex) => (
                      <option key={optionIndex} value={optionIndex}>Option {optionIndex + 1}</option>
                    ))}
                  </select>
                </label>

                <label style={{ fontSize: '0.75rem' }}>
                  <span className="admin-muted">Explanation (shown after marking)</span>
                  <input
                    className="admin-input"
                    value={question.explanation}
                    onChange={(event) => updateQuestion(index, { explanation: event.target.value })}
                    style={{ marginTop: 4 }}
                  />
                </label>
              </div>
            </div>
          ))}
        </div>

        <div className="ap-actions" style={{ marginTop: 14 }}>
          <button type="button" className="ap-button" onClick={() => setQuestions((current) => [...current, emptyQuestion()])}>
            Add question
          </button>
          <button className="admin-button" type="submit" disabled={busy || form.title.trim().length < 3}>
            {busy ? 'Saving…' : form.id ? 'Save changes' : 'Create quiz'}
          </button>
          {form.id && (
            <button type="button" className="ap-button" onClick={reset}>Cancel edit</button>
          )}
        </div>
      </form>

      <div className="ap-table-wrap">
        <table className="ap-table">
          <thead>
            <tr>
              <th>Quiz</th>
              <th>Module</th>
              <th>Questions</th>
              <th>Pass</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {quizzes.length === 0 && <tr><td colSpan={6} className="ap-empty">No quizzes yet.</td></tr>}
            {quizzes.map((quiz) => (
              <tr key={quiz.id}>
                <td>
                  <div className="ap-name">{quiz.title}</div>
                  <div className="ap-email">/{quiz.slug}</div>
                </td>
                <td>{quiz.module_slug || '—'}</td>
                <td>{quiz.questions.length}</td>
                <td>{quiz.pass_score}%</td>
                <td>
                  <span className="ap-chip" data-tone={quiz.published ? 'green' : 'default'}>
                    {quiz.published ? 'published' : 'draft'}
                  </span>
                </td>
                <td>
                  <div className="ap-actions">
                    <button type="button" className="ap-button" onClick={() => edit(quiz)}>Edit</button>
                    <button type="button" className="ap-button" data-variant="danger" onClick={() => void remove(quiz)}>Delete</button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
