import { DocumentLink } from "@/components/common/data-display"
import { Skeleton } from "@/components/ui/skeleton"
import { formatDate, formatFileSize } from "@/lib/format"

/** A resume as the applicant picked it. Null name: only the stored (renamed) file is known. */
export type ApplicantResume = {
  /** Where staff open it: a route that makes a short-lived signed link. */
  href: string
  file: { name: string; size: number | null } | null
}

/** A waiver the volunteer signed. */
export type ApplicantSignedWaiver = {
  id: string
  fileName: string | null
  fileSize: number | null
  uploadedAt: string
  /** The event it was for; null for the organization's own waiver. */
  eventTitle: string | null
  isImage: boolean
}

export type ApplicantDocumentsProps = {
  /** Null when no resume was submitted; undefined while it loads. */
  resume: ApplicantResume | null | undefined
  /** Newest first; undefined while they load. */
  waivers: ApplicantSignedWaiver[] | undefined
  /** Where staff open one signed waiver (a route that makes a signed link). */
  waiverHref: (waiver: ApplicantSignedWaiver) => string
  /** Set when the documents couldn't be loaded. */
  error?: string | null
  /** Heading level of "Resume" and "Waiver" inside their section. */
  headingLevel?: 3 | 4
}

function detail(kind: string, size: number | null): string {
  return size ? `${kind} · ${formatFileSize(size)}` : kind
}

/**
 * Figma "Volunteer CRM" > Documents: the resume, then the signed waivers, as
 * file chips that open the file. Read-only (the designers asked for no delete
 * here). The resume chip shows the file's own name and size; one submitted
 * before those were kept reads "Resume · PDF".
 */
export function ApplicantDocuments({ resume, waivers, waiverHref, error = null, headingLevel = 3 }: ApplicantDocumentsProps) {
  const Heading = headingLevel === 3 ? "h3" : "h4"

  if (error) return <p className="text-body-sm text-muted-foreground">{error}</p>

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <Heading className="text-body-sm text-muted-foreground">Resume</Heading>
        {resume === undefined ? (
          <Skeleton className="h-12 w-full max-w-61" />
        ) : resume ? (
          <DocumentLink
            href={resume.href}
            name={resume.file?.name ?? "Resume"}
            detail={detail("PDF", resume.file?.size ?? null)}
          />
        ) : (
          <p className="text-body-sm text-muted-foreground">No resume was submitted.</p>
        )}
      </div>

      <div className="flex flex-col gap-2">
        <Heading className="text-body-sm text-muted-foreground">Waiver</Heading>
        {waivers === undefined ? (
          <Skeleton className="h-12 w-full max-w-61" />
        ) : waivers.length === 0 ? (
          <p className="text-body-sm text-muted-foreground">No signed waiver.</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {waivers.map((waiver) => (
              <li key={waiver.id} className="flex flex-col gap-1">
                <DocumentLink
                  href={waiverHref(waiver)}
                  name={waiver.fileName ?? "Signed waiver"}
                  detail={detail(waiver.isImage ? "Image" : "PDF", waiver.fileSize)}
                />
                <span className="text-caption-sm text-muted-foreground">
                  Signed {formatDate(waiver.uploadedAt)}
                  {waiver.eventTitle && ` for ${waiver.eventTitle}`}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
