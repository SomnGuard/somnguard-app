import { describe, expect, it } from '@jest/globals';
import {
  getPasswordStrength,
  hasLowercase,
  hasMaxLength,
  hasMinLength,
  hasNoSpaces,
  hasNumber,
  hasSymbol,
  hasUppercase,
  isAllowedEmailDomain,
  isRequired,
  isStrongPassword,
  isValidColombianPhone,
  isValidEmail,
  isValidName,
  isValidNameLength,
  onlyDigits,
  onlyNameChars,
} from '@/shared/utils/validation';

describe('email validation', () => {
  it('accepts a well-formed email after trimming and rejects malformed input', () => {
    expect(isValidEmail(' user@example.com ')).toBe(true);
    expect(isValidEmail('user.example.com')).toBe(false);
    expect(isValidEmail('user@')).toBe(false);
    expect(isValidEmail('')).toBe(false);
  });

  it('allows known provider domains without depending on email casing', () => {
    expect(isAllowedEmailDomain('USER@GMAIL.COM')).toBe(true);
    expect(isAllowedEmailDomain(' user@outlook.es ')).toBe(true);
    expect(isAllowedEmailDomain('user@unknown.example')).toBe(false);
    expect(isAllowedEmailDomain('user@')).toBe(false);
    expect(isAllowedEmailDomain('gmail.com')).toBe(false);
  });
});

describe('field and phone validation', () => {
  it('checks required values and trimmed length boundaries', () => {
    expect(isRequired('  ')).toBe(false);
    expect(isRequired(' value ')).toBe(true);
    expect(hasMinLength('  ab ', 2)).toBe(true);
    expect(hasMinLength('a', 2)).toBe(false);
    expect(hasMaxLength('abc', 3)).toBe(true);
    expect(hasMaxLength('abcd', 3)).toBe(false);
  });

  it('normalizes digits and validates a ten-digit Colombian phone number', () => {
    expect(onlyDigits('+57 (300) 123-4567')).toBe('573001234567');
    expect(isValidColombianPhone('(300) 123-4567')).toBe(true);
    expect(isValidColombianPhone('300 123 456')).toBe(false);
  });
});

describe('name validation', () => {
  it('checks the permitted length after trimming', () => {
    expect(isValidNameLength(' A ')).toBe(false);
    expect(isValidNameLength(' Ana ')).toBe(true);
    expect(isValidNameLength('A'.repeat(26))).toBe(false);
  });

  it('accepts letters and single spaces, including accented Spanish letters', () => {
    expect(isValidName(' María José ')).toBe(true);
    expect(isValidName('Ana  María')).toBe(false);
    expect(isValidName('Ana3')).toBe(false);
    expect(isValidName('Ana-María')).toBe(false);
  });

  it('removes digits and symbols while preserving allowed name characters', () => {
    expect(onlyNameChars('J0h@n-Á')).toBe('JhnÁ');
    expect(onlyNameChars('María José')).toBe('María José');
  });
});

describe('password validation', () => {
  it('detects each required character class and whitespace', () => {
    expect(hasUppercase('Ab')).toBe(true);
    expect(hasUppercase('ab')).toBe(false);
    expect(hasLowercase('Ab')).toBe(true);
    expect(hasLowercase('AB')).toBe(false);
    expect(hasNumber('a1')).toBe(true);
    expect(hasNumber('ab')).toBe(false);
    expect(hasSymbol('a!')).toBe(true);
    expect(hasSymbol('ab')).toBe(false);
    expect(hasNoSpaces('ab')).toBe(true);
    expect(hasNoSpaces('a b')).toBe(false);
  });

  it('requires length, letter cases, a number, a symbol, and no spaces', () => {
    expect(isStrongPassword('Abcdef12!')).toBe(true);
    expect(isStrongPassword('Abc1!')).toBe(false);
    expect(isStrongPassword('abcdef12!')).toBe(false);
    expect(isStrongPassword('ABCDEF12!')).toBe(false);
    expect(isStrongPassword('Abcdefgh!')).toBe(false);
    expect(isStrongPassword('Abcdef12')).toBe(false);
    expect(isStrongPassword('Abcdef 12!')).toBe(false);
  });

  it('scores empty, weak, medium, good, and strong passwords with space penalties', () => {
    expect(getPasswordStrength('')).toEqual({ level: 'weak', score: 0 });
    expect(getPasswordStrength('abc')).toEqual({ level: 'weak', score: 1 });
    expect(getPasswordStrength(' !')).toEqual({ level: 'weak', score: 0 });
    expect(getPasswordStrength('A bcD1!')).toEqual({ level: 'weak', score: 2 });
    expect(getPasswordStrength('abcD1')).toEqual({ level: 'medium', score: 3 });
    expect(getPasswordStrength('abcD1!')).toEqual({ level: 'good', score: 4 });
    expect(getPasswordStrength('Abcdef12!')).toEqual({ level: 'strong', score: 5 });
  });
});