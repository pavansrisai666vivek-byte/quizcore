import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import api, { getErrorMessage } from '../services/api';

const MAX_WARNINGS = 4;

const formatCountdown = (seconds) => {
  const safe = Math.max(0, seconds);
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
};

const TakeQuizPage = () => {
  const [searchParams] = useSearchParams();
  const configId = searchParams.get('configId') || '';

  const [examSession, setExamSession] = useState(null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [selectedAnswers, setSelectedAnswers] = useState({});
  const [submissionResult, setSubmissionResult] = useState(null);

  // Anti-cheat state
  const [warningCount, setWarningCount] = useState(0);
  const [warningModal, setWarningModal] = useState(null);
  const isSubmittingRef = useRef(false);
  const lastViolationAtRef = useRef(0);
  const answersRef = useRef({});
  const sessionRef = useRef(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    answersRef.current = selectedAnswers;
  }, [selectedAnswers]);

  useEffect(() => {
    sessionRef.current = examSession;
  }, [examSession]);

  const startExam = async () => {
    if (!configId) return;
    setError('');
    setSubmissionResult(null);
    setWarningCount(0);
    setWarningModal(null);
    setLoading(true);
    try {
      const res = await api.post('/quizzes/start', { quizConfigId: Number(configId) });
      const session = res.data.data;

      const serverNowMs = new Date(session.serverTime).getTime();
      const expiresMs = new Date(session.expiresAt).getTime();
      const initialSecs = Math.max(0, Math.floor((expiresMs - serverNowMs) / 1000));

      setExamSession(session);
      setSecondsLeft(initialSecs);
      setSelectedAnswers({});
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to start protected quiz.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    startExam();
  }, [configId]);

  const submitExam = async ({ terminatedForCheating = false } = {}) => {
    const activeSession = sessionRef.current;
    if (!activeSession || isSubmittingRef.current) return;
    isSubmittingRef.current = true;
    setError('');

    const answers = Object.entries(answersRef.current).map(([questionId, selectedOption]) => ({
      questionId,
      selectedOption
    }));

    if (!terminatedForCheating && answers.length < activeSession.questions.length) {
      isSubmittingRef.current = false;
      setError(
        `Please answer all ${activeSession.questions.length} questions before submitting. Evaluation runs only after completing the full quiz.`
      );
      return;
    }

    setLoading(true);
    try {
      const res = await api.post('/quizzes/submit', {
        examSessionToken: activeSession.examSessionToken,
        terminatedForCheating,
        answers
      });
      setSubmissionResult(res.data.data);
      setWarningModal(null);
    } catch (err) {
      setError(getErrorMessage(err, 'Quiz submission failed.'));
    } finally {
      setLoading(false);
      isSubmittingRef.current = false;
    }
  };

  // Timer tick
  useEffect(() => {
    if (!examSession || submissionResult) return undefined;
    const timer = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [examSession, submissionResult]);

  // Anti-cheat event listeners (tab switch, blur, copy, right-click)
  useEffect(() => {
    if (!examSession || submissionResult) return undefined;

    const triggerViolation = async (reason) => {
      const now = Date.now();
      // Debounce rapid duplicate events (e.g. visibilitychange + blur firing together)
      if (now - lastViolationAtRef.current < 1500 || isSubmittingRef.current) {
        return;
      }
      lastViolationAtRef.current = now;

      try {
        const res = await api.post('/quizzes/violation', {
          examSessionToken: sessionRef.current.examSessionToken,
          reason
        });
        const info = res.data.data;
        setWarningCount(info.warningCount);

        if (info.shouldTerminate) {
          setWarningModal({
            title: 'Quiz Terminated Automatically',
            message: `You reached ${MAX_WARNINGS} of ${MAX_WARNINGS} warnings (${reason}). Your quiz is being submitted and terminated now.`,
            fatal: true
          });
          await submitExam({ terminatedForCheating: true });
        } else {
          setWarningModal({
            title: `Cheating Warning ${info.warningCount} of ${MAX_WARNINGS}`,
            message: `${reason}. After ${MAX_WARNINGS} warnings, your quiz will automatically terminate.`,
            fatal: false
          });
        }
      } catch {
        // Ignore network blip during violation logging
      }
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        triggerViolation('Switched tab or minimized browser window');
      }
    };

    const onWindowBlur = () => {
      triggerViolation('Left exam window');
    };

    const onCopy = (e) => {
      e.preventDefault();
      triggerViolation('Attempted to copy question text');
    };

    const onContextMenu = (e) => {
      e.preventDefault();
      triggerViolation('Right-click disabled during protected exam');
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('blur', onWindowBlur);
    document.addEventListener('copy', onCopy);
    document.addEventListener('contextmenu', onContextMenu);

    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('blur', onWindowBlur);
      document.removeEventListener('copy', onCopy);
      document.removeEventListener('contextmenu', onContextMenu);
    };
  }, [examSession, submissionResult]);

  const answeredCount = useMemo(
    () => Object.keys(selectedAnswers).length,
    [selectedAnswers]
  );

  const timerClass =
    secondsLeft <= 20
      ? 'timer-pill danger'
      : secondsLeft <= 60
        ? 'timer-pill warning'
        : 'timer-pill';

  if (!configId) {
    return (
      <div className="card">
        <h3>Select a quiz from Assessments</h3>
        <Link to="/student" className="btn">
          Go to Assessments
        </Link>
      </div>
    );
  }

  return (
    <div style={{ userSelect: examSession && !submissionResult ? 'none' : 'auto' }}>
      {error && <div className="alert alert-error">{error}</div>}

      {/* Anti-Cheat Warning Modal */}
      {warningModal && (
        <div className="modal-backdrop">
          <div className="modal-card">
            <h2 style={{ color: 'var(--danger)', marginBottom: '0.5rem' }}>
              {warningModal.title}
            </h2>
            <p style={{ color: 'var(--text-muted)', marginBottom: '1.25rem' }}>
              {warningModal.message}
            </p>
            {!warningModal.fatal && (
              <button
                type="button"
                className="btn-danger"
                onClick={() => setWarningModal(null)}
              >
                I Understand — Return to Quiz
              </button>
            )}
          </div>
        </div>
      )}

      {loading && !examSession && (
        <div className="card">Preparing protected quiz session...</div>
      )}

      {/* Active Protected Exam */}
      {examSession && !submissionResult && (
        <div>
          <div className="card" style={{ position: 'sticky', top: '0.75rem', zIndex: 20 }}>
            <div className="flex-between">
              <div>
                <h3 style={{ margin: 0 }}>{examSession.quizTitle}</h3>
                <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                  Completed {answeredCount} of {examSession.questions.length} questions •
                  Protected Mode Active
                </div>
              </div>
              <div className="flex-row">
                <span
                  className={`badge ${
                    warningCount >= 3
                      ? 'badge-hard'
                      : warningCount > 0
                        ? 'badge-medium'
                        : 'badge-easy'
                  }`}
                  style={{ padding: '0.4rem 0.75rem' }}
                >
                  Warnings: {warningCount} / {MAX_WARNINGS}
                </span>
                <span className={timerClass}>
                  {formatCountdown(secondsLeft)}
                </span>
              </div>
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              submitExam({ terminatedForCheating: false });
            }}
          >
            {examSession.questions.map((q, idx) => (
              <div className="card" key={q._id}>
                <div className="flex-between" style={{ marginBottom: '0.75rem' }}>
                  <strong>
                    Q{idx + 1}. {q.question}
                  </strong>
                  <span className={`badge badge-${q.difficulty || 'medium'}`}>
                    {(q.difficulty || 'medium').toUpperCase()}
                  </span>
                </div>

                {q.options.map((opt, optIdx) => {
                  const isSelected = selectedAnswers[q._id] === optIdx;
                  return (
                    <label
                      key={optIdx}
                      className={`option-card ${isSelected ? 'selected' : ''}`}
                    >
                      <input
                        type="radio"
                        name={`q-${q._id}`}
                        checked={isSelected}
                        onChange={() =>
                          setSelectedAnswers((prev) => ({ ...prev, [q._id]: optIdx }))
                        }
                        style={{ width: 'auto' }}
                      />
                      <span>{opt}</span>
                    </label>
                  );
                })}
              </div>
            ))}

            <button
              type="submit"
              disabled={loading || answeredCount < examSession.questions.length}
              style={{ padding: '0.75rem 1.5rem' }}
            >
              {loading
                ? 'Evaluating Quiz...'
                : answeredCount < examSession.questions.length
                  ? `Answer all questions (${answeredCount}/${examSession.questions.length})`
                  : 'Submit Full Quiz for Evaluation'}
            </button>
          </form>
        </div>
      )}

      {/* Post-Evaluation Result Card */}
      {submissionResult && (
        <div className="card">
          <div className="flex-between">
            <div>
              <h2 style={{ marginBottom: '0.2rem' }}>
                {submissionResult.terminatedForCheating
                  ? 'Quiz Terminated Due to Violations'
                  : 'Quiz Completed & Evaluated'}
              </h2>
              <p style={{ margin: 0, color: 'var(--text-muted)' }}>
                {submissionResult.quizTitle} • Submitted{' '}
                {new Date(submissionResult.submittedAt || submissionResult.date).toLocaleString()}
              </p>
            </div>
            <span
              className={`badge ${
                submissionResult.terminatedForCheating
                  ? 'badge-hard'
                  : submissionResult.passed
                    ? 'badge-easy'
                    : 'badge-hard'
              }`}
              style={{ fontSize: '0.92rem', padding: '0.4rem 0.9rem' }}
            >
              {submissionResult.terminatedForCheating
                ? 'TERMINATED'
                : submissionResult.passed
                  ? 'PASSED'
                  : 'FAILED'}
            </span>
          </div>

          <div className="grid-4" style={{ marginTop: '1.25rem' }}>
            <div className="kpi-card">
              <div className="kpi-label">Marks</div>
              <div className="kpi-value">
                {submissionResult.score} / {submissionResult.total}
              </div>
            </div>
            <div className="kpi-card kpi-success">
              <div className="kpi-label">Percentage</div>
              <div className="kpi-value">{submissionResult.percentage}%</div>
            </div>
            <div className="kpi-card kpi-warning">
              <div className="kpi-label">Violations</div>
              <div className="kpi-value">
                {submissionResult.violationCount || 0} / {MAX_WARNINGS}
              </div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Time Taken</div>
              <div className="kpi-value">
                {submissionResult.timeTakenSeconds !== null
                  ? `${submissionResult.timeTakenSeconds}s`
                  : '—'}
              </div>
            </div>
          </div>

          <div className="flex-row">
            <Link to="/student/gradebook" className="btn">
              Open Gradebook
            </Link>
            <Link to="/student" className="btn btn-secondary">
              Back to Assessments
            </Link>
          </div>
        </div>
      )}
    </div>
  );
};

export default TakeQuizPage;
