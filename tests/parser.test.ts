import { describe, it, expect } from 'vitest';
import {
  parseCreateNotebook,
  parseListNotebooks,
  parseListChatThreads,
  parseNotebookDetail,
  parseAddSource,
  parseGenerateArtifact,
  parseArtifacts,
  parseChatStream,
  parseChatWithCitations,
  parseSourceSummary,
  parseStudioConfig,
  parseQuota,
  parseQuotaSummary,
  parseModelOptions,
  parseNotebookToolsets,
  parseToolsetPreferences,
  parseResearchResults,
} from '../src/parser.js';

function wrapEnvelope(rpcId: string, inner: unknown): string {
  return ")]}'\n999\n" + JSON.stringify([['wrb.fr', rpcId, JSON.stringify(inner), null]]);
}

describe('parseCreateNotebook', () => {
  it('extracts notebook ID from position [2]', () => {
    const raw = wrapEnvelope('CCqFvf', ['', null, 'abc-def-123']);
    const result = parseCreateNotebook(raw);
    expect(result.notebookId).toBe('abc-def-123');
  });

  it('extracts the auto-allocated default chat thread from position [11][0][0]', () => {
    // Mirrors a real CCqFvf response: notebookId at [2], thread tuple at [11].
    const raw = wrapEnvelope('CCqFvf', [
      '', null, 'nb-uuid', null, null,
      [1, false, true, null, null, null, 1, null, null, null, null, null, false],
      null, null, null, null, null,
      [['thread-uuid-aaaa']],
    ]);
    const result = parseCreateNotebook(raw);
    expect(result.notebookId).toBe('nb-uuid');
    expect(result.threadId).toBe('thread-uuid-aaaa');
  });

  it('returns empty threadId when the trailing tuple is missing (legacy/older response)', () => {
    const raw = wrapEnvelope('CCqFvf', ['', null, 'nb-uuid']);
    const result = parseCreateNotebook(raw);
    expect(result.notebookId).toBe('nb-uuid');
    expect(result.threadId).toBe('');
  });

  it('throws on missing ID', () => {
    const raw = wrapEnvelope('CCqFvf', ['', null, '']);
    expect(() => parseCreateNotebook(raw)).toThrow('Failed to parse notebook ID');
  });
});

describe('parseListChatThreads', () => {
  it('extracts thread IDs from [[[id1], [id2], ...]]', () => {
    const raw = wrapEnvelope('hPTbtc', [
      [['thread-1'], ['thread-2'], ['thread-3']],
    ]);
    expect(parseListChatThreads(raw)).toEqual(['thread-1', 'thread-2', 'thread-3']);
  });

  it('returns single thread for the typical default-only notebook', () => {
    const raw = wrapEnvelope('hPTbtc', [[['only-thread']]]);
    expect(parseListChatThreads(raw)).toEqual(['only-thread']);
  });

  it('returns empty array when the notebook has no threads', () => {
    const raw = wrapEnvelope('hPTbtc', [[]]);
    expect(parseListChatThreads(raw)).toEqual([]);
  });

  it('skips entries without a string thread ID', () => {
    const raw = wrapEnvelope('hPTbtc', [
      [['thread-1'], [null], [], ['thread-2']],
    ]);
    expect(parseListChatThreads(raw)).toEqual(['thread-1', 'thread-2']);
  });

  it('returns empty for malformed envelope', () => {
    const raw = wrapEnvelope('hPTbtc', null);
    expect(parseListChatThreads(raw)).toEqual([]);
  });
});

describe('parseListNotebooks', () => {
  it('extracts notebooks with UUID IDs', () => {
    const raw = wrapEnvelope('wXbhsf', [
      [
        ['My Notebook', [['s1'], ['s2']], '12345678-abcd-1234-abcd-123456789abc'],
        ['Another', [], '87654321-dcba-4321-dcba-cba987654321'],
      ],
    ]);
    const notebooks = parseListNotebooks(raw);
    expect(notebooks).toHaveLength(2);
    expect(notebooks[0]!.title).toBe('My Notebook');
    expect(notebooks[0]!.id).toBe('12345678-abcd-1234-abcd-123456789abc');
    expect(notebooks[0]!.sourceCount).toBe(2);
  });

  it('returns empty for invalid data', () => {
    const raw = wrapEnvelope('wXbhsf', null);
    expect(parseListNotebooks(raw)).toEqual([]);
  });
});

describe('parseNotebookDetail', () => {
  it('extracts title and sources', () => {
    const raw = wrapEnvelope('rLM1Ne', [
      ['Test Notebook', [
        [['src-id-1'], 'Source 1', [null, 1500]],
        [['src-id-2'], 'Source 2', [null, 3000, null, null, null, null, null, ['https://example.com']]],
      ], 'nb-uuid'],
    ]);
    const detail = parseNotebookDetail(raw);
    expect(detail.title).toBe('Test Notebook');
    expect(detail.sources).toHaveLength(2);
    expect(detail.sources[0]!.id).toBe('src-id-1');
    expect(detail.sources[0]!.wordCount).toBe(1500);
    expect(detail.sources[1]!.url).toBe('https://example.com');
  });
});

describe('parseAddSource', () => {
  it('extracts source ID and title', () => {
    const raw = wrapEnvelope('izAoDd', [
      [[['source-uuid-123'], 'Wikipedia: TypeScript']],
    ]);
    const result = parseAddSource(raw);
    expect(result.sourceId).toBe('source-uuid-123');
    expect(result.title).toBe('Wikipedia: TypeScript');
  });

  it('extracts source ID from file source RPC (no title)', () => {
    // ADD_SOURCE_FILE (o4cbdc) returns sourceId but no title
    const raw = wrapEnvelope('o4cbdc', [
      [[['file-source-uuid-789']]],
    ]);
    const result = parseAddSource(raw);
    expect(result.sourceId).toBe('file-source-uuid-789');
    expect(result.title).toBe('');
  });
});

describe('parseGenerateArtifact', () => {
  it('extracts artifact ID and title', () => {
    const raw = wrapEnvelope('R7cb6c', [
      ['artifact-uuid-456', 'Deep Dive Audio', 1],
    ]);
    const result = parseGenerateArtifact(raw);
    expect(result.artifactId).toBe('artifact-uuid-456');
    expect(result.title).toBe('Deep Dive Audio');
  });
});

describe('parseArtifacts', () => {
  it('extracts artifacts with media URLs', () => {
    const downloadUrl = 'https://lh3.googleusercontent.com/notebooklm/test=m140-dv';
    const streamUrl = 'https://lh3.googleusercontent.com/notebooklm/test=m140';

    const raw = wrapEnvelope('gArtLc', [
      [
        ['art-1', 'Audio', 1, [[['src-1']]], null, null,
          [null, [null, 2, null, [['src-1']], 'en', null, 1],
            downloadUrl, streamUrl, true,
            [[downloadUrl, 4, 'audio/mp4'], [streamUrl, 1, 'audio/mp4']],
            [300, 5000000],
          ],
        ],
      ],
    ]);
    const artifacts = parseArtifacts(raw);
    expect(artifacts).toHaveLength(1);
    expect(artifacts[0]!.id).toBe('art-1');
    expect(artifacts[0]!.downloadUrl).toBe(downloadUrl);
    expect(artifacts[0]!.streamUrl).toBe(streamUrl);
    expect(artifacts[0]!.durationSeconds).toBe(300);
    expect(artifacts[0]!.sourceIds).toEqual(['src-1']);
  });

  it('returns empty for invalid data', () => {
    const raw = wrapEnvelope('gArtLc', null);
    expect(parseArtifacts(raw)).toEqual([]);
  });
});

describe('parseChatStream', () => {
  it('extracts last text and thread ID', () => {
    const chunk1 = ['Thinking...', null, ['thread-1', 'resp-1', 1]];
    const chunk2 = ['Here is my full answer about TypeScript.', null, ['thread-1', 'resp-1', 2]];

    const raw = ")]}'\n999\n" + JSON.stringify([
      ['wrb.fr', null, JSON.stringify(chunk1), null],
      ['wrb.fr', null, JSON.stringify(chunk2), null],
    ]);

    const result = parseChatStream(raw);
    expect(result.text).toBe('Here is my full answer about TypeScript.');
    expect(result.threadId).toBe('thread-1');
    expect(result.responseId).toBe('resp-1');
    expect(result.thinking).toBeUndefined();
  });

  it('extracts Gemini 4 thinking chain without letting thought-only chunks overwrite answer text', () => {
    // Thought-only doc chunk: Ys[4] === 2
    const thoughtElement = [
      0, 20, null, null, null, null, null, null,
      [
        // thought.elements: paragraph at [2] -> runs at [0] -> textRun at [2] -> content at [0]
        [[0, 20, [[[0, 20, ['Checking source 1.']]]]]],
        'Analyzing sources',
      ],
    ];
    const thoughtChunk = [[
      'Internal reasoning text',
      null,
      ['thread-g4', 'resp-g4', 1],
      null,
      [[[thoughtElement], []], null, null, [], 2],
    ]];
    const answerChunk = [[
      'Final grounded answer.',
      null,
      ['thread-g4', 'resp-g4', 2],
      null,
      [[[thoughtElement, [0, 22, [[[0, 22, ['Final grounded answer.']]]]]], []], null, null, [], 1],
    ]];

    const raw = ")]}'\n999\n" + JSON.stringify([
      ['wrb.fr', null, JSON.stringify(thoughtChunk), null],
      ['wrb.fr', null, JSON.stringify(answerChunk), null],
    ]);

    const result = parseChatStream(raw);
    expect(result.text).toBe('Final grounded answer.');
    expect(result.thinking).toContain('Analyzing sources');
    expect(result.thinking).toContain('Checking source 1.');
    expect(result.threadId).toBe('thread-g4');
    expect(result.responseId).toBe('resp-g4');
  });

  it('returns empty text when stream only contains thought-only chunks (Ys.type === 2)', () => {
    const thoughtOnlyChunk = [[
      'Still reasoning...',
      null,
      ['thread-g4', 'resp-g4', 1],
      null,
      [[[], []], null, null, [], 2],
    ]];
    const raw = ")]}'\n999\n" + JSON.stringify([
      ['wrb.fr', null, JSON.stringify(thoughtOnlyChunk), null],
    ]);

    const result = parseChatStream(raw);
    expect(result.text).toBe('');
    expect(result.thinking).toBe('Still reasoning...');
    expect(result.threadId).toBe('thread-g4');
  });
});

describe('parseChatWithCitations', () => {
  function buildChatWithCitations(
    text: string,
    threadId: string,
    responseId: string,
    inlineRefs: unknown[],
    retrievalChunks: unknown[],
  ): string {
    const answerSegments = [
      [[0, text.length, [[[ 0, text.length, [text]]]]]], // [4][0][0] answer text
      inlineRefs, // [4][0][1] inline citation refs
    ];
    const payload = [
      [
        text,
        null,
        [threadId, responseId, 2],
        null,
        [answerSegments, null, null, retrievalChunks, 1],
      ],
    ];
    return ")]}'\n999\n" + JSON.stringify([
      ['wrb.fr', null, JSON.stringify(payload), null],
    ]);
  }

  it('extracts citations by joining inline refs with retrieval chunks', () => {
    const inlineRefs = [
      [['chunk-abc'], [null, 10, 25]],
      [['chunk-def'], [null, 50, 80]],
    ];
    const retrievalChunks = [
      [['chunk-abc'], [null, null, 0.95, [[null, 100, 200]], ['Excerpt from source one.'], [[['source-uuid-1']]]]],
      [['chunk-def'], [null, null, 0.72, [[null, 300, 400]], ['Excerpt from source two.'], [[['source-uuid-2']]]]],
    ];

    const raw = buildChatWithCitations(
      'Answer with [1] and [2] citations.',
      'thread-42', 'resp-42',
      inlineRefs, retrievalChunks,
    );

    const result = parseChatWithCitations(raw);
    expect(result.text).toBe('Answer with [1] and [2] citations.');
    expect(result.threadId).toBe('thread-42');
    expect(result.responseId).toBe('resp-42');
    expect(result.citations).toHaveLength(2);

    expect(result.citations[0]).toEqual({
      index: 1,
      sourceId: 'source-uuid-1',
      relevance: 0.95,
      charStart: 10,
      charEnd: 25,
      excerpt: 'Excerpt from source one.',
      chunkId: 'chunk-abc',
    });

    expect(result.citations[1]).toEqual({
      index: 2,
      sourceId: 'source-uuid-2',
      relevance: 0.72,
      charStart: 50,
      charEnd: 80,
      excerpt: 'Excerpt from source two.',
      chunkId: 'chunk-def',
    });
  });

  it('returns empty citations when no citation data exists', () => {
    const chunk = ['Plain answer without citations.', null, ['thread-1', 'resp-1', 2]];
    const raw = ")]}'\n999\n" + JSON.stringify([
      ['wrb.fr', null, JSON.stringify(chunk), null],
    ]);

    const result = parseChatWithCitations(raw);
    expect(result.text).toBe('Plain answer without citations.');
    expect(result.citations).toEqual([]);
  });

  it('handles nested excerpt tree in retrieval chunks', () => {
    const inlineRefs = [
      [['chunk-nested'], [null, 0, 15]],
    ];
    const retrievalChunks = [
      [['chunk-nested'], [null, null, 0.88, [[null, 0, 30]], [['Part one. ', ['Part two.']]], [[['src-1']]]]],
    ];

    const raw = buildChatWithCitations('Answer [1]', 't', 'r', inlineRefs, retrievalChunks);
    const result = parseChatWithCitations(raw);
    expect(result.citations).toHaveLength(1);
    expect(result.citations[0]!.excerpt).toBe('Part one. Part two.');
    expect(result.citations[0]!.charStart).toBe(0);
    expect(result.citations[0]!.charEnd).toBe(15);
  });

  it('handles inline refs without matching retrieval chunks', () => {
    const inlineRefs = [
      [['chunk-orphan'], [null, 5, 20]],
    ];

    const raw = buildChatWithCitations('Answer [1]', 't', 'r', inlineRefs, []);
    const result = parseChatWithCitations(raw);
    expect(result.citations).toHaveLength(1);
    expect(result.citations[0]).toEqual({
      index: 1,
      sourceId: null,
      relevance: null,
      charStart: 5,
      charEnd: 20,
      excerpt: '',
      chunkId: 'chunk-orphan',
    });
  });

  it('handles multiple inline refs to the same chunk', () => {
    const inlineRefs = [
      [['chunk-abc'], [null, 10, 30]],
      [['chunk-abc'], [null, 80, 100]],
    ];
    const retrievalChunks = [
      [['chunk-abc'], [null, null, 0.9, [[null, 0, 50]], ['Source text.'], [[['src-1']]]]],
    ];

    const raw = buildChatWithCitations('Answer with repeated citations.', 't', 'r', inlineRefs, retrievalChunks);
    const result = parseChatWithCitations(raw);
    expect(result.citations).toHaveLength(2);
    expect(result.citations[0]!.chunkId).toBe('chunk-abc');
    expect(result.citations[0]!.charStart).toBe(10);
    expect(result.citations[1]!.chunkId).toBe('chunk-abc');
    expect(result.citations[1]!.charStart).toBe(80);
  });

  it('extracts web search citations and knowledge origin citations from W1a oneof branches', () => {
    const inlineRefs = [
      [['chunk-web'], [null, 0, 20]],
      [['chunk-drive'], [null, 25, 45]],
    ];
    const retrievalChunks = [
      // meta[5][1][0] = EphemeralWebsite [url, title, domain]
      [['chunk-web'], [null, null, 0.91, [[null, 0, 50]], ['Web snippet.'], [null, [['https://blog.google/gemini-4', 'Gemini 4 Announcement', 'blog.google']]]]],
      // meta[5][2] = KnowledgeOrigin [originType, originId]
      [['chunk-drive'], [null, null, 0.85, [[null, 0, 40]], ['Drive doc excerpt.'], [null, null, [2, 'drive-file-123']]]],
    ];

    const raw = buildChatWithCitations('Web [1] and Drive [2].', 't-w', 'r-w', inlineRefs, retrievalChunks);
    const result = parseChatWithCitations(raw);

    expect(result.citations).toHaveLength(2);
    expect(result.citations[0]).toEqual({
      index: 1,
      sourceId: null,
      sourceType: 'web',
      url: 'https://blog.google/gemini-4',
      title: 'Gemini 4 Announcement',
      relevance: 0.91,
      charStart: 0,
      charEnd: 20,
      excerpt: 'Web snippet.',
      chunkId: 'chunk-web',
    });
    expect(result.citations[1]).toEqual({
      index: 2,
      sourceId: null,
      sourceType: 'knowledge_origin',
      knowledgeOriginType: 2,
      knowledgeOriginId: 'drive-file-123',
      relevance: 0.85,
      charStart: 25,
      charEnd: 45,
      excerpt: 'Drive doc excerpt.',
      chunkId: 'chunk-drive',
    });
  });
});

describe('parseSourceSummary', () => {
  it('extracts source ID and summary', () => {
    const raw = wrapEnvelope('tr032e', [
      [[['src-uuid']]],
      'This source discusses TypeScript fundamentals.',
    ]);
    const result = parseSourceSummary(raw);
    expect(result.sourceId).toBe('src-uuid');
    expect(result.summary).toBe('This source discusses TypeScript fundamentals.');
  });
});

describe('parseStudioConfig', () => {
  it('extracts audio, explainer, slide, and doc types', () => {
    const raw = wrapEnvelope('sqTeoe', [
      [
        // audioTypes section
        [[[1, 'Deep Dive', 'A conversational deep dive'], [2, 'Briefing', 'A quick summary']]],
        // explainerTypes section
        [[[10, 'Tutorial', 'Step-by-step tutorial']]],
        // slideTypes section
        [[[20, 'Presentation', 'Slide deck']]],
        // docTypes section
        [[['Study Guide', 'Comprehensive study guide'], ['FAQ', 'Frequently asked questions']]],
      ],
    ]);
    const config = parseStudioConfig(raw);
    expect(config.audioTypes).toHaveLength(2);
    expect(config.audioTypes[0]!.id).toBe(1);
    expect(config.audioTypes[0]!.name).toBe('Deep Dive');
    expect(config.audioTypes[1]!.name).toBe('Briefing');
    expect(config.explainerTypes).toHaveLength(1);
    expect(config.slideTypes).toHaveLength(1);
    expect(config.docTypes).toHaveLength(2);
    expect(config.docTypes[0]!.name).toBe('Study Guide');
  });

  it('returns empty arrays for invalid data', () => {
    const raw = wrapEnvelope('sqTeoe', null);
    const config = parseStudioConfig(raw);
    expect(config.audioTypes).toEqual([]);
    expect(config.docTypes).toEqual([]);
  });
});

describe('parseQuota (GetOrCreateAccount)', () => {
  it('should parse free tier account info', () => {
    const raw = wrapEnvelope('ZwVcOc', [
      [null, [1, 100, 50, 500000, 1], [true], [[1]], [false, 1, 1, 1]],
    ]);
    const result = parseQuota(raw);
    expect(result.planType).toBe(1);
    expect(result.notebookLimit).toBe(100);
    expect(result.sourceLimit).toBe(50);
    expect(result.sourceWordLimit).toBe(500000);
    expect(result.isPlus).toBe(false);
  });

  it('should parse plus tier account info', () => {
    const raw = wrapEnvelope('ZwVcOc', [
      [null, [6, 500, 600, 500000, 3], [true], [[1]], [true, 1, 3, 3]],
    ]);
    const result = parseQuota(raw);
    expect(result.planType).toBe(6);
    expect(result.notebookLimit).toBe(500);
    expect(result.sourceLimit).toBe(600);
    expect(result.sourceWordLimit).toBe(500000);
    expect(result.isPlus).toBe(true);
  });
});

describe('parseResearchResults', () => {
  it('extracts completed research results', () => {
    // entry = [researchId, meta, ts1, ts2]
    // meta = [notebookId, [query,1], innerStatus, results, completedStatus]
    const raw = wrapEnvelope('e3bVqc', [[
      ['research-uuid', ['notebook-uuid', ['quantum computing', 1], 1,
        [
          ['https://example.com/article1', 'Quantum Computing 2026', 'Latest breakthroughs', 1],
          ['https://example.com/article2', 'Qubits Explained', 'How qubits work', 1],
        ],
        2,
      ], [1774210380, 566237000], [1774210371, 553385000]],
    ]]);
    const { status, results } = parseResearchResults(raw);
    expect(status).toBe(2);
    expect(results).toHaveLength(2);
    expect(results[0]!.url).toBe('https://example.com/article1');
    expect(results[0]!.title).toBe('Quantum Computing 2026');
    expect(results[0]!.description).toBe('Latest breakthroughs');
    expect(results[1]!.url).toBe('https://example.com/article2');
  });

  it('returns pending status when research is not complete', () => {
    const raw = wrapEnvelope('e3bVqc', [[
      ['research-uuid', ['notebook-uuid', ['query', 1], 1, null, 1], [1774210371, 553385000], [1774210371, 553385000]],
    ]]);
    const { status, results } = parseResearchResults(raw);
    expect(status).toBe(1); // meta[4]=1 means pending
    expect(results).toHaveLength(0);
  });

  it('returns empty for invalid data', () => {
    const raw = wrapEnvelope('e3bVqc', null);
    const { status, results } = parseResearchResults(raw);
    expect(status).toBe(0);
    expect(results).toHaveLength(0);
  });
});

describe('parseModelOptions (EnujNd)', () => {
  it('extracts available models and default model name', () => {
    const raw = wrapEnvelope('EnujNd', [
      [
        ['models/gemini-4-flash', 'Fast', null, 'Quick everyday answers'],
        ['models/gemini-4-pro', 'Thinking', null, 'Deep reasoning with Gemini 4'],
      ],
      'models/gemini-4-pro',
    ]);
    const result = parseModelOptions(raw);
    expect(result.defaultModel).toBe('models/gemini-4-pro');
    expect(result.models).toEqual([
      { name: 'models/gemini-4-flash', displayName: 'Fast', description: 'Quick everyday answers' },
      { name: 'models/gemini-4-pro', displayName: 'Thinking', description: 'Deep reasoning with Gemini 4' },
    ]);
  });

  it('returns empty list for null payload', () => {
    const raw = wrapEnvelope('EnujNd', null);
    expect(parseModelOptions(raw)).toEqual({ models: [], defaultModel: '' });
  });
});

describe('parseNotebookToolsets (EEr8Nb) & parseToolsetPreferences (WW9MQ)', () => {
  it('extracts per-notebook toolsets including Web search toggle state', () => {
    const raw = wrapEnvelope('EEr8Nb', [
      [
        [
          'notebooks/nb-1/toolsetPreferences/web_search',
          2, // preference = disabled
          2, // effectiveState = disabled
          [
            'toolsets/web_search',
            ['toolsets/web_search', ['Web', 'Search the web for answers', 'https://icon/web.svg']],
            null,
            1,
            1, // connectionStatus = connected
          ],
        ],
        [
          'notebooks/nb-1/toolsetPreferences/google_drive',
          1, // enabled
          1, // effectiveState = enabled
          [
            'toolsets/google_drive',
            ['toolsets/google_drive', ['Google Drive', 'Search Drive files', 'https://icon/drive.svg']],
            null,
            1,
            1,
          ],
        ],
      ],
    ]);

    const toolsets = parseNotebookToolsets(raw);
    expect(toolsets).toHaveLength(2);
    expect(toolsets[0]).toEqual({
      name: 'notebooks/nb-1/toolsetPreferences/web_search',
      id: 'web_search',
      displayName: 'Web',
      description: 'Search the web for answers',
      iconUrl: 'https://icon/web.svg',
      enabled: false,
      connected: true,
    });
    expect(toolsets[1]!.id).toBe('google_drive');
    expect(toolsets[1]!.enabled).toBe(true);
  });

  it('extracts global toolset preferences from WW9MQ including /preference suffix and default effective state', () => {
    const raw = wrapEnvelope('WW9MQ', [
      [
        [
          'toolsets/7d8b6f2a-4c91-4e3b-9a15-8f2c4d6e0b31/preference',
          ['toolsets/7d8b6f2a-4c91-4e3b-9a15-8f2c4d6e0b31', ['网页', 'Web grounding', 'https://www.gstatic.com/tailwind/_/static/external_logos/web_search_logo.png']],
          1,    // effective state = enabled
          null, // no override
          1,    // connected
        ],
      ],
    ]);
    const prefs = parseToolsetPreferences(raw);
    expect(prefs).toEqual([
      {
        name: 'toolsets/7d8b6f2a-4c91-4e3b-9a15-8f2c4d6e0b31/preference',
        id: '7d8b6f2a-4c91-4e3b-9a15-8f2c4d6e0b31',
        displayName: '网页',
        description: 'Web grounding',
        iconUrl: 'https://www.gstatic.com/tailwind/_/static/external_logos/web_search_logo.png',
        enabled: true,
        connected: true,
      },
    ]);
  });
});

describe('parseQuotaSummary (EylDcb)', () => {
  it('extracts rolling/weekly usage windows (used & remaining) and per-action cost statuses', () => {
    const resetSec = 1796950800; // 2026-12-11T01:00:00.000Z
    const raw = wrapEnvelope('EylDcb', [
      1, // status
      [
        // cec: [0..3 unused, 4=window(1=current,2=weekly), 5=[sec,nanos], 6=percentageUsed(c4a), 7=percentageRemaining(KGc)]
        [null, null, null, null, 1, [resetSec, 0], 42.5, 57.5],
        [null, null, null, null, 2, [resetSec + 86400, 0], 18, 82],
      ],
      null,
      [
        // dec: [0=action, 1=allowed(o1), 2=concurrencyLimit(j9c), 3=costTier(sGb), 4=windowCode(k3c), 5=estimatedCostPercent(Xqc)]
        [3, true, 6, 4, 1, 3.6254166666666667],
        [16, true, null, 1, 1, 0.03958333333333333],
        [14, false, null, 1, 1, 0.0004166666666666667],
      ],
    ]);

    const summary = parseQuotaSummary(raw);
    expect(summary.windows).toEqual([
      {
        window: 'current',
        windowCode: 1,
        percentageUsed: 42.5,
        percentageRemaining: 57.5,
        resetAt: new Date(resetSec * 1000).toISOString(),
      },
      {
        window: 'weekly',
        windowCode: 2,
        percentageUsed: 18,
        percentageRemaining: 82,
        resetAt: new Date((resetSec + 86400) * 1000).toISOString(),
      },
    ]);
    expect(summary.actions).toEqual([
      {
        action: 3,
        label: 'Video Overview (Cinematic)',
        allowed: true,
        concurrencyLimit: 6,
        costTier: 4,
        windowCode: 1,
        estimatedCostPercent: 3.6254166666666667,
        estimatedRunsPerWindow: 27,
      },
      {
        action: 16,
        label: 'Chat (Agentic / Gemini 4)',
        allowed: true,
        costTier: 1,
        windowCode: 1,
        estimatedCostPercent: 0.03958333333333333,
        estimatedRunsPerWindow: 2526,
      },
      {
        action: 14,
        allowed: false,
        costTier: 1,
        windowCode: 1,
        estimatedCostPercent: 0.0004166666666666667,
        estimatedRunsPerWindow: 240000,
      },
    ]);
    // Ensure old misnamed fields are not emitted
    expect('remaining' in summary.actions[0]!).toBe(false);
    expect('usageRatio' in summary.actions[0]!).toBe(false);
  });

  it('derives percentageRemaining as 100 - percentageUsed when field 8 (KGc) is omitted', () => {
    const raw = wrapEnvelope('EylDcb', [
      1,
      [[null, null, null, null, 1, [1796950800, 0], 35.25]],
      null,
      [],
    ]);
    const summary = parseQuotaSummary(raw);
    expect(summary.windows[0]!.percentageRemaining).toBeCloseTo(64.75, 6);
  });

  it('omits estimatedRunsPerWindow when estimatedCostPercent is zero or absent', () => {
    const raw = wrapEnvelope('EylDcb', [
      1,
      [],
      null,
      [
        [1, true, 6, 3, 1, 0],
        [2, true, null, 2, 1, null],
      ],
    ]);
    const summary = parseQuotaSummary(raw);
    expect(summary.actions[0]!.estimatedRunsPerWindow).toBeUndefined();
    expect(summary.actions[1]!.estimatedCostPercent).toBeUndefined();
    expect(summary.actions[1]!.estimatedRunsPerWindow).toBeUndefined();
  });

  it('returns empty windows and actions for null payload', () => {
    expect(parseQuotaSummary(wrapEnvelope('EylDcb', null))).toEqual({ windows: [], actions: [] });
  });
});
