import { personalize } from './template';
import type { Contact } from './types';

/** True when this list contact has a saved per-person message override. */
export function hasCustomMessage(contact: Contact): boolean {
  return typeof contact.customMessage === 'string';
}

/** Live shared-template text for one person, with placeholders filled in. */
export function renderedTemplateMessage(
  contact: Pick<Contact, 'name' | 'nickname'>,
  template: string,
  placeholder: string,
): string {
  return personalize(template, contact.name, placeholder, contact.nickname ?? '');
}

/**
 * Message shown on the Text tab and used in the sms: link.
 * A saved `customMessage` wins; otherwise the live rendered template is used.
 */
export function messageForContact(
  contact: Contact,
  template: string,
  placeholder: string,
): string {
  return hasCustomMessage(contact)
    ? (contact.customMessage as string)
    : renderedTemplateMessage(contact, template, placeholder);
}

/** Drop `customMessage` so the contact follows the live shared template again. */
export function clearCustomMessage(contact: Contact): Contact {
  if (!('customMessage' in contact)) return contact;
  const next = { ...contact };
  delete next.customMessage;
  return next;
}

/**
 * Save a Text-tab edit for one person. If the edited text exactly matches the
 * live rendered template, the override is cleared instead of stored.
 */
export function withCustomMessage(
  contact: Contact,
  nextMessage: string,
  template: string,
  placeholder: string,
): Contact {
  if (nextMessage === renderedTemplateMessage(contact, template, placeholder)) {
    return clearCustomMessage(contact);
  }
  return { ...contact, customMessage: nextMessage };
}

/** Apply a Text-tab edit to one contact in a list, leaving everyone else unchanged. */
export function setContactMessage(
  contacts: Contact[],
  id: string,
  nextMessage: string,
  template: string,
  placeholder: string,
): Contact[] {
  return contacts.map((contact) =>
    contact.id === id
      ? withCustomMessage(contact, nextMessage, template, placeholder)
      : contact,
  );
}

/** Clear one person's override so they use the live rendered template again. */
export function resetContactMessage(contacts: Contact[], id: string): Contact[] {
  return contacts.map((contact) =>
    contact.id === id ? clearCustomMessage(contact) : contact,
  );
}
