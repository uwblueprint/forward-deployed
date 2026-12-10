import { formatAnswer, type ApplicationAnswer } from "@/lib/applicationAnswers"

/**
 * Figma "Application answers": each question in small grey text above its
 * answer, with the question's helper text under it when it has some.
 */
export function ApplicationAnswers({ answers, size = "sm" }: { answers: ApplicationAnswer[]; size?: "sm" | "md" }) {
  const text = size === "md" ? "text-body-md" : "text-body-sm"
  if (answers.length === 0) {
    return <p className="text-body-sm text-muted-foreground">This application had no questions.</p>
  }

  return (
    <dl className="flex flex-col gap-4">
      {answers.map((answer) => (
        <div key={answer.questionId} className="flex flex-col gap-0.5">
          <dt className="flex flex-col text-caption-md text-muted-foreground">
            {answer.question}
            {answer.description && <span className="text-caption-sm text-tertiary-foreground">{answer.description}</span>}
          </dt>
          <dd
            className={answer.answer === null ? `${text} text-muted-foreground` : `${text} wrap-anywhere whitespace-pre-wrap`}
          >
            {formatAnswer(answer.answer)}
          </dd>
        </div>
      ))}
    </dl>
  )
}
