import { keyToPublicUrl, ownedFeedbackImageKeys } from './object-url';

describe('ownedFeedbackImageKeys', () => {
  it('returns the feedback keys uploaded by the author', () => {
    expect(ownedFeedbackImageKeys('feedback/u1/a.png', 'u1')).toEqual(['feedback/u1/a.png']);
  });

  it('splits the newline-joined form and accepts full storage URLs', () => {
    const value = `feedback/u1/a.png\n${keyToPublicUrl('feedback/u1/b.png')}`;

    expect(ownedFeedbackImageKeys(value, 'u1')).toEqual(['feedback/u1/a.png', 'feedback/u1/b.png']);
  });

  it('returns guest uploads only for a record without an author', () => {
    expect(ownedFeedbackImageKeys('feedback/a.png', null)).toEqual(['feedback/a.png']);
    expect(ownedFeedbackImageKeys('feedback/a.png', 'u1')).toEqual([]);
    expect(ownedFeedbackImageKeys('feedback/u2/a.png', null)).toEqual([]);
  });

  it.each([
    'feedback/u2/a.png',
    'html/project-source.html',
    'css/project-style.css',
    'profile/u1/avatar.png',
    'feedback/u1/nested/a.png',
    'feedback/u1/',
    'https://evil.example/feedback/u1/a.png',
    'data:image/png;base64,AAAA',
  ])('ignores %s for author u1', (value) => {
    expect(ownedFeedbackImageKeys(value, 'u1')).toEqual([]);
  });

  it('returns nothing for an empty value', () => {
    expect(ownedFeedbackImageKeys(null, 'u1')).toEqual([]);
    expect(ownedFeedbackImageKeys('', 'u1')).toEqual([]);
  });
});
