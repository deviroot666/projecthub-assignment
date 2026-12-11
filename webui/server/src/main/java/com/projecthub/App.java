package com.projecthub;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class App {
    public static void main(String[] args) {
        LogCharset.init();   // T-44: 리다이렉트된 로그는 UTF-8
        MaskingPrintStream.install();   // T-40: System.out/err 로 직접 나가는 줄도 PC 경로·계정명을 가린다
        SpringApplication.run(App.class, args);
    }
}
