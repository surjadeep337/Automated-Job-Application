// Questions we never send to the AI and never auto-answer: the user must answer these.
export const SENSITIVE =
  /caste|religio|disab|handicap|ethnic|\brace\b|salary|\bctc\b|compensation|income|visa|sponsor|work (authori[sz]ation|permit)|criminal|convict|arrest|police|aadhaar|aadhar|passport|bank|ifsc|medical|health|pregnan|marital|political/i;

// Profile fields kept out of the AI prompt (data minimisation). The rules fill these directly.
export const OMIT_FROM_AI = new Set([
  'dob', 'phone', 'email', 'regNo', 'gender', 'fatherName', 'motherName',
]);
