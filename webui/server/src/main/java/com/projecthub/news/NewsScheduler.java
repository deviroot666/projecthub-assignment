package com.projecthub.news;

import java.time.OffsetDateTime;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;

/** 1분마다 주기가 된 소스를 수집한다. news.scheduler.enabled=false 면 아예 만들어지지 않는다(테스트용). */
@Configuration
@EnableScheduling
@ConditionalOnProperty(name = "news.scheduler.enabled", havingValue = "true", matchIfMissing = true)
public class NewsScheduler {
    private final NewsCollector collector;

    public NewsScheduler(NewsCollector collector) { this.collector = collector; }

    @Scheduled(initialDelay = 10_000, fixedDelay = 60_000)
    void tick() { collector.runDue(OffsetDateTime.now(NewsText.KST)); }
}
