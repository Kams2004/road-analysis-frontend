/**
 * Cluster-first hazards: candidate clusters (Validations only) / confirmed hazards, cluster
 * review (Validations "Group by cluster", Accept / Reject cluster), new
 * lifecycle events, duplicate-video upload prompt and the related settings.
 */
const texts: Record<string, string> = {
  "cr.q.candidates": "Candidates ({n})",
  "cr.q.candidateHint": "Candidate cluster: not a hazard yet and not shown to units. Accepting it creates the hazard (HZ- code).",
  "cr.cluster.candidateMember": "Candidate cluster {code}",
  "hzl.tl.confirmedFrom": "Confirmed (was {code})",
  "cr.toast.confirmedAs": "{prev} confirmed as hazard {code}",
  // Hazard statuses
  "m6.status.candidate": "Candidate",
  "m6.status.dismissed": "Dismissed",
  "cr.hs.candidate": "Candidate — not a hazard yet",
  "cr.hs.active": "Confirmed",
  "cr.hs.resolved": "Resolved",
  "cr.hs.dismissed": "Dismissed",
  "cr.hs.candidate.title": "Not validated yet: only unreviewed AI detections. Not shown to units.",
  "cr.hs.active.title": "Confirmed by a reviewer or the AI auto-accept. Shown to units.",
  "cr.hs.resolved.title": "Confirmed, then resolved (manual, video passes, votes or expiry).",
  "cr.tab.active": "Confirmed",
  "cr.tab.resolved": "Resolved",
  "cr.filter.pending": "Review",
  "cr.filter.pendingAll": "Any review state",
  "cr.filter.pendingYes": "With detections to review",
  "cr.filter.pendingNo": "Nothing to review",

  // Member counts
  "cr.mc.detections": "{n} detections",
  "cr.mc.validated": "{n} validated",
  "cr.mc.pending": "{n} pending",
  "cr.mc.location": "{n} location pending",
  "cr.mc.resolved": "{n} resolved",
  "cr.mc.rejected": "{n} rejected",
  "cr.card.toReview": "{n} to review",
  "cr.member.rejected": "Rejected: {reason}",

  // Cluster decisions
  "cr.acceptCluster": "Accept cluster",
  "cr.rejectCluster": "Reject cluster",
  "cr.reviewCluster": "Review cluster",
  "cr.accept.title": "Accept cluster {code}",
  "cr.accept.descCandidate": "The {n} pending detections are validated and this {type} becomes a confirmed hazard, shown to units.",
  "cr.accept.desc": "The {n} pending detections of this confirmed hazard are validated.",
  "cr.accept.locationHint": "{n} detections waiting for a location review are validated automatically when their approximate position is usable.",
  "cr.accept.onlyLocation": "Only detections waiting for a location review: fix their location first.",
  "cr.reject.title": "Reject cluster {code}",
  "cr.reject.descCandidate": "The {n} unreviewed detections are rejected with this reason. A candidate left without detections is deleted.",
  "cr.reject.desc": "The {n} unreviewed detections are rejected with this reason. The confirmed hazard and its validated detections are kept.",
  "cr.toast.acceptTitle": "Cluster {code} accepted",
  "cr.toast.rejectTitle": "Cluster {code} rejected",
  "cr.toast.deletedTitle": "Cluster {code} rejected and removed",
  "cr.toast.accepted": "{n} accepted",
  "cr.toast.autoValidated": "{n} auto-validated",
  "cr.toast.rejected": "{n} rejected",
  "cr.toast.skipped": "{n} skipped",
  "m6.err.nothing_to_review": "This cluster has no detection left to review. Refresh the list.",
  "m6.err.invalid_reason": "Unknown rejection reason.",

  // Validations — grouped by cluster
  "cr.group.label": "Group by cluster",
  "cr.group.hint": "One row per hazard: accept or reject all its detections at once.",
  "cr.q.title": "Clusters to review",
  "cr.q.hint": "Detections of the same hazard are reviewed together. Re-sightings of confirmed hazards are validated automatically and never appear here.",
  "cr.q.sort.pending_count": "Most detections to review",
  "cr.q.sort.last_detected_at": "Most recently seen",
  "cr.q.sort.max_confidence": "Highest confidence",
  "cr.q.sort.code": "Hazard code",
  "cr.q.empty": "No cluster to review.",
  "cr.q.toReview": "{n} detections to review",
  "cr.q.split": "{p} pending · {l} location pending",
  "cr.q.maxConf": "max {v}",
  "cr.q.confirmedHint": "Already confirmed: these new detections were not validated automatically.",
  "cr.q.openIndividually": "Open individually",
  "cr.q.openTrack": "Open in Hazard Track",
  "cr.q.noMembers": "No detection to show.",
  "cr.q.moreMembers": "{shown} of {n} detections shown.",
  "cr.q.showAll": "Show all",
  "cr.focus.title": "Detections of cluster {code}",
  "cr.focus.clear": "Show all detections",
  "cr.unclustered.title": "Detections without a hazard",
  "cr.unclustered.hint": "No usable position yet, so not attached to any hazard. Detections waiting for a location review are in the Location review tab.",
  "cr.cluster.none": "No hazard yet",
  "cr.cluster.belongs": "{code} · {n} detections",
  "cr.cluster.candidateHint": "Candidate hazard: accepting this detection confirms it.",

  // Hazard Track — detail
  "cr.detail.pendingTitle": "{n} detections to review",
  "cr.detail.pendingHint": "New detections of this confirmed hazard waiting for a review.",

  // Lifecycle timeline
  "hzl.kind.confirmed": "Confirmed",
  "hzl.kind.merged": "Merged",
  "hzl.tl.confirmed": "Confirmed (candidate → active)",
  "hzl.tl.notSeenPassJob": "Not seen in pass {i}/{n} (job {job})",
  "hzl.tl.notSeenPass": "Not seen in pass {i}/{n}",
  "hzl.tl.notSeenJob": "Not seen (job {job})",
  "hzl.tl.merged": "Merged duplicate hazard {code}",
  "hzl.tl.mergedN": "Merged duplicate hazard {code} ({n} detections)",
  "hzl.reason.not_approaching": "Not approaching the spot",
  "m6.action.resight": "Re-sighting (auto-validated)",
  "rej.code.not_seen_again": "Not seen again",

  // Upload — duplicate video
  "m7.dup.title": "Video already processed",
  "m7.dup.processedOn": "This video was already processed on {date} (job {job}).",
  "m7.dup.processed": "This video was already processed (job {job}).",
  "m7.dup.queued": "This video is already queued or being processed (job {job}).",
  "m7.dup.hint": "Processing it again creates new detections of the same hazards.",
  "m7.dup.open": "Open it",
  "m7.dup.force": "Process again",

  // Settings — hazard lifecycle
  "set.hl.pass_require_approach": "Require an approach",
  "set.hl.pass_require_approach.help": "A pass counts only when the track shows the unit approaching the spot, with it ahead of the camera.",
  "set.hl.pass_approach_min_m": "Minimum approach",
  "set.hl.pass_approach_min_m.help": "Distance the unit must cover towards the spot for the pass to count.",
  "set.hl.p.auto_confirm_resightings": "Auto-validate re-sightings",
  "set.hl.p.auto_confirm_resightings.help": "New detections of a confirmed hazard are validated automatically and skip the review queue.",
  "set.hl.flag.no_auto_confirm": "re-sightings reviewed",
}

export default texts
