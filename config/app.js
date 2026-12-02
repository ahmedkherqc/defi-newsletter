'use strict';

/** App-level settings: timezone for the daily archive and the video card. */

// Day boundaries for the archive are computed in this timezone.
const TIMEZONE = process.env.APP_TIMEZONE || 'Africa/Cairo';

/**
 * The video card. First match wins:
 *   1. videoId     a single video
 *   2. playlistId  a playlist
 *   3. channelId   the channel's newest upload, read from its RSS feed
 *   4. none        a search card that opens YouTube search in a new tab
 *
 * YouTube retired the embedded search player (listType=search answers with
 * "Error 153"), so a channel is the practical way to keep this card filled.
 */
const YOUTUBE = {
  videoId: '',
  playlistId: '',
  channelId: 'UCIJXOvggjKtCagMfxvcCzAA', // Sky News Arabia, Arabic
  // Used by the search fallback and to label the card.
  searchQuery: 'ملخص أخبار اليوم',
};

module.exports = { TIMEZONE, YOUTUBE };
