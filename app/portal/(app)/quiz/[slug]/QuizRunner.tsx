'use client';

/**
 * Quiz runner.
 *
 * Answers live only in component state until submission. The result view is
 * rendered from the server's response, which is also the only place the correct
 * answers and explanations ever appear.
 */

import { useRouter } from 'next/navigation';
import { useState } from 'react';

interface Question {
  prompt: string;
  options: string[];
}

interface ReviewItem {
  prompt: string;
  chosen: number;
  answer: number;
  explanation: string;
}

interface Result {
  score: number;
  correct: number;
  total: number;
  passed: boolean;
  review: ReviewItem[];
}

export default function QuizRunner({
  slug,
  passScore,
  questions,
}: {
  slug: string;
  passScore: number;
  questions: Question[];
}) {
  const router = useRouter();
  const [answers, setAnswers] = useState<number[]>(() => questions.map(() => -1));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<Result | null>(null);

  const allAnswered = answers.every((value) => value >= 0);

  async function submit() {
    setBusy(true);
    setError('');

    try {
      const response = await fetch(`/api/portal/quiz/${slug}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ answers }),
      });
      const body = (await response.json()) as (Result & { ok?: boolean; error?: string });

      if (!response.ok || !body.ok) {
        setError(body.error ?? 'The quiz could not be submitted.');
        setBusy(false);
        return;
      }

      setResult(body);
      setBusy(false);
      router.refresh();
    } catch {
      setError('Could not reach the server. Check your connection.');
      setBusy(false);
    }
  }

  function retake() {
    setAnswers(questions.map(() => -1));
    setResult(null);
    setError('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  if (result) {
    return (
      <div className="portal-form">
        <div className="portal-score">
          <strong>{result.score}%</strong>
          <div>
            <div style={{ fontWeight: 600 }}>
              {result.passed ? 'Passed' : 'Not passed yet'}
            </div>
            <div className="portal-small" style={{ color: 'rgba(244,239,230,.7)' }}>
              {result.correct} of {result.total} correct · pass mark {passScore}%
            </div>
          </div>
          <div style={{ marginLeft: 'auto', display: 'flex', gap: 8 }}>
            <button type="button" className="portal-button portal-button-secondary" onClick={retake}>
              Try again
            </button>
          </div>
        </div>

        <div className="portal-rows">
          {result.review.map((item, index) => {
            const correct = item.chosen === item.answer;
            return (
              <div key={item.prompt} className="portal-card">
                <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                  <span className="portal-badge" data-tone={correct ? 'green' : 'red'}>
                    {correct ? 'Correct' : 'Review'}
                  </span>
                  <strong style={{ fontSize: 14, lineHeight: 1.45 }}>
                    {index + 1}. {item.prompt}
                  </strong>
                </div>
                <p className="portal-small" style={{ margin: '10px 0 0' }}>
                  <span className="portal-muted">Your answer: </span>
                  {item.chosen >= 0 ? questions[index]?.options[item.chosen] : '—'}
                </p>
                {!correct && (
                  <p className="portal-small" style={{ margin: '4px 0 0' }}>
                    <span className="portal-muted">Correct answer: </span>
                    {questions[index]?.options[item.answer]}
                  </p>
                )}
                {item.explanation && (
                  <p className="portal-small portal-muted" style={{ margin: '8px 0 0', lineHeight: 1.55 }}>
                    {item.explanation}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="portal-form">
      {questions.map((question, index) => (
        <fieldset key={question.prompt} className="portal-question" style={{ border: '1px solid var(--portal-line)' }}>
          <h3>{index + 1}. {question.prompt}</h3>
          {question.options.map((option, optionIndex) => (
            <label key={option} className="portal-option">
              <input
                type="radio"
                name={`question-${index}`}
                checked={answers[index] === optionIndex}
                onChange={() => {
                  const next = [...answers];
                  next[index] = optionIndex;
                  setAnswers(next);
                }}
              />
              <span>{option}</span>
            </label>
          ))}
        </fieldset>
      ))}

      {error && <div className="portal-notice" data-tone="error" role="alert">{error}</div>}

      <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
        <button className="portal-button" type="button" onClick={submit} disabled={busy || !allAnswered}>
          {busy ? 'Marking…' : 'Submit answers'}
        </button>
        <span className="portal-small portal-muted">
          {answers.filter((value) => value >= 0).length} of {questions.length} answered
        </span>
      </div>
    </div>
  );
}
