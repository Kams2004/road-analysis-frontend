/**
 * Rejection reasons: labels of the seeded reason codes (rej.code.<code>,
 * custom reasons have none and show their own label), the reason kinds
 * (rej.kind.*: what a rejection teaches the training set) and the
 * Settings → Hazards → Rejection reasons page (rr.*).
 * Codes already labelled elsewhere are not repeated here:
 * ai_not_a_sign (traffic-signs.ts); ai_off_road, ai_not_grounded,
 * ai_traffic_queue, ai_moving_vehicle, ai_box_too_large (parked-vehicle.ts).
 */
const texts: Record<string, string> = {
  // All types
  "rej.code.not_road_side": "Not road-side",
  "rej.code.image_quality": "Poor image quality",
  "rej.code.duplicate": "Duplicate detection",
  "rej.code.out_of_frame": "Out of frame",
  "rej.code.inside_view": "Inside view (camera facing the driver)",
  "rej.code.low_confidence": "Low confidence",
  "rej.code.ai_verifier": "Rejected by AI verifier",
  // Potholes
  "rej.code.shadow": "Shadow / lighting",
  "rej.code.water_reflection": "Water reflection",
  "rej.code.manhole": "Manhole / drain",
  "rej.code.road_marking": "Road marking",
  "rej.code.dirt_patch": "Dirt / gravel patch",
  "rej.code.crack_or_tyre_marks": "Crack / tyre marks",
  "rej.code.road_patch": "Road patch / tar repair edge",
  "rej.code.broken_edge": "Broken road edge / shoulder",
  "rej.code.vegetation": "Vegetation / bush",
  "rej.code.debris": "Object / debris (sand, stones)",
  // Traffic signs
  "rej.code.person_as_sign": "Person as sign",
  "rej.code.bike_as_stop": "Vehicle / motorbike part",
  "rej.code.pole_as_sign": "Pole / post",
  "rej.code.street_light": "Street light",
  "rej.code.sign_not_visible": "Sign not visible",
  "rej.code.billboard": "Advertising board / shop sign",
  "rej.code.vehicle_sticker": "Sticker or plate on a vehicle",
  "rej.code.tree_as_sign": "Tree / vegetation",
  // Speed bumps
  "rej.code.road_edge": "Road edge / curb",
  "rej.code.ditch": "Ditch / trench",
  "rej.code.speed_bump_ok": "Already validated",
  "rej.code.pothole_or_damage": "Pothole / damaged road",
  "rej.code.marking_or_crossing": "Road marking / pedestrian crossing",
  // Parked vehicles
  "rej.code.not_a_vehicle": "Not a vehicle",

  // Kinds
  "rej.kind.false_positive": "AI mistake (teaches the model)",
  "rej.kind.real_redundant": "Real but redundant",
  "rej.kind.unusable": "Can't judge (not used for training)",
  "rej.kind.false_positive.short": "AI mistake",
  "rej.kind.real_redundant.short": "Real, redundant",
  "rej.kind.unusable.short": "Can't judge",
  "rej.kind.false_positive.help": "The object is not there: the rejected crop becomes a negative training example.",
  "rej.kind.real_redundant.help": "The object is real (duplicate, already validated): it is filed as a positive training sample.",
  "rej.kind.unusable.help": "The image does not allow a decision: the detection is excluded from training.",
  "rej.kind.label": "Kind",

  // Settings page
  "set.page.rejectionReasons": "Rejection reasons",
  "set.page.rejectionReasons.desc": "Reasons offered when rejecting a detection, and what each one teaches the training set.",
  "rr.intro": "Each reason has a kind that decides how a rejection feeds the training data. System reasons are fixed; custom reasons can be edited.",
  "rr.col.code": "Code",
  "rr.col.label": "Label",
  "rr.col.description": "Description",
  "rr.col.kind": "Kind",
  "rr.col.origin": "Origin",
  "rr.system": "System",
  "rr.custom": "Custom",
  "rr.systemFixed": "System reason: its kind cannot be changed.",
  "rr.search": "Search a reason…",
  "rr.noMatch": "No reason matches this search.",
  "rr.empty": "No reason for this type.",
  "rr.loadFailed": "Could not load the rejection reasons",
  "rr.saved": "Reason updated",
  "rr.saveFailed": "Could not update the reason",
  "rr.kindChanged": "Kind changed: past training samples of this reason are re-filed.",
  "rr.edit": "Edit",
  "rr.save": "Save",
  "rr.add.title": "Add a custom reason",
  "rr.add.desc": "The code is derived from the label. The new reason is offered right away in Validations.",
  "rr.add.type": "Detection type",
  "rr.add.label": "Label",
  "rr.add.description": "Description (optional)",
  "rr.add.code": "Code: {code}",
  "rr.add.submit": "Add reason",
  "rr.added": "Reason added",
  "rr.addFailed": "Could not add the reason",
}

export default texts
