// The 7 roles, in the fixed order of the protocol (spec/protocol.md, sections 1 and 3).

export type Kind = "advocate" | "judge";

export const ADVOCATES = [
  { id: "jon-snow", name: "Jon Snow", side: "defense" },
  { id: "tyrion-lannister", name: "Tyrion Lannister", side: "defense" },
  { id: "daenerys-targaryen", name: "Daenerys Targaryen", side: "prosecution" },
  { id: "grey-worm", name: "Grey Worm", side: "prosecution" },
] as const;

export const JUDGES = [
  { id: "judge-a-duty-and-right", name: "Judge A: Duty and Right" },
  { id: "judge-b-harm-and-liberty", name: "Judge B: Harm and Liberty" },
  { id: "judge-c-power-and-responsibility", name: "Judge C: Power and Responsibility" },
] as const;

export const ROLES: { id: string; name: string; kind: Kind }[] = [
  ...ADVOCATES.map(({ id, name }) => ({ id, name, kind: "advocate" as const })),
  ...JUDGES.map(({ id, name }) => ({ id, name, kind: "judge" as const })),
];
