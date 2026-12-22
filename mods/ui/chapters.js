import { t } from 'i18next';

function marker(title, start, duration, videoID, i, picture) {
    return {
        title: {
            simpleText: title
        },
        startMillis: start,
        durationMillis: duration,
        thumbnailDetails: {
            thumbnails: [
                {
                    url: picture || `https://i.ytimg.com/vi/${videoID}/hqdefault.jpg`,
                    width: 320,
                    height: 180
                }
            ]
        },
        // OK sur une ligne de la liste des chapitres : aller au passage.
        onTap: {
            innertubeCommand: {
                seekToVideoTimestampCommand: { videoId: videoID, offsetFromVideoStartMilliseconds: String(start) }
            }
        },
        onActive: {
            innertubeCommand: {
                clickTrackingParams: null,
                entityUpdateCommand: {
                    entityBatchUpdate: {
                        mutations: [
                            {
                                entityKey: `${videoID}-sync`,
                                type: 'ENTITY_MUTATION_TYPE_REPLACE',
                                payload: {
                                    markersEngagementPanelSyncEntity: {
                                        key: `${videoID}-sync`,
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

export function chapterMarkers(videoID, chapters, videoDuration, pictureOf) {
    const markers = chapters.filter((chapter) => chapter.time < videoDuration).map((chapter, i, list) => {
        const next = list[i + 1];
        const duration = (next ? next.time : videoDuration) - chapter.time;
        return marker(chapter.name, String(chapter.time), String(duration), videoID, i, pictureOf && pictureOf(chapter));
    });
    return markerEntity(videoID, markers);
}
