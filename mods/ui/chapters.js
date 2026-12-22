import { t } from 'i18next';

function marker(title, start, duration, videoID, i) {
    return {
        title: {
            simpleText: title
        },
        startMillis: start,
        durationMillis: duration,
        thumbnailDetails: {
            thumbnails: [
                {
                    url: `https://i.ytimg.com/vi/${videoID}/hqdefault.jpg`,
                    width: 320,
                    height: 180
                }
            ]
        },
        // Un appui sur la carte du chapitre, dans la description, va au passage.
        onTap: {
            innertubeCommand: {
                watchEndpoint: { videoId: videoID, startTimeSeconds: Math.floor(Number(start) / 1000) }
            }
        },
        onActive: {
            innertubeCommand: {
                clickTrackingParams: null,
                entityUpdateCommand: {
                    entityBatchUpdate: {
                        mutations: [
                            {
                                entityKey: `${videoID}${start}${duration}`,
                                type: 'ENTITY_MUTATION_TYPE_REPLACE',
                                payload: {
                                    markersEngagementPanelSyncEntity: {
                                        key: `${videoID}${start}${duration}`,
                                        panelId: 'engagement-panel-macro-markers-description-chapters',
                                        activeItemIndex: i,
                                        syncEnabled: true
                                    }
                                }
                            }
                        ]
                    }
                }
            }
        }
    }
}

function markerEntity(videoID, markers) {
    return {
        entityKey: `${videoID}-key`,
        type: 'ENTITY_MUTATION_TYPE_REPLACE',
        payload: {
            macroMarkersListEntity: {
                key: `${videoID}-key`,
                externalVideoId: videoID,
                markersList: {
                    markerType: 'MARKER_TYPE_CHAPTERS',
                    markers: markers,
                    headerTitle: {
                        runs: [
                            {
                                text: t('player.chapters.title')
                            }
                        ]
                    },
                    onTap: {
                        innertubeCommand: {
                            clickTrackingParams: null,
                            changeEngagementPanelVisibilityAction: {
                                targetId: 'engagement-panel-macro-markers-description-chapters',
                                visibility: 'ENGAGEMENT_PANEL_VISIBILITY_EXPANDED'
                            }
                        }
                    },
                    markersEdu: {
                        enterNudgeText: {
                            runs: [
                                {
                                    text: t('player.chapters.enterNudge')
                                }
                            ]
                        },
                        enterNudgeA11yText: t('player.chapters.enterNudge'),
                        navNudgeText: {
                            runs: [
                                {
                                    text: t('player.chapters.navNudge')
                                }
                            ]
                        },
                        navNudgeA11yText: t('player.chapters.navNudgeA11y')
                    },
                    loggingDirectives: {
                        trackingParams: null,
                        enableDisplayloggerExperiment: true
                    }
                }
            }
        }
    }
}

export function chapterMarkers(videoID, chapters, videoDuration) {
    const markers = chapters.filter((chapter) => chapter.time < videoDuration).map((chapter, i, list) => {
        const next = list[i + 1];
        const duration = (next ? next.time : videoDuration) - chapter.time;
        return marker(chapter.name, String(chapter.time), String(duration), videoID, i);
    });
    return markerEntity(videoID, markers);
}
