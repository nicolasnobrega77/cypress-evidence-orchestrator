# Segurança e privacidade das evidências

Este repositório contém somente massa sintética e execução local.

Ao adaptar o laboratório para um ambiente autorizado:

- nunca versione tokens, cookies, URLs privadas ou dados de clientes;
- mantenha a função de redação de cabeçalhos sensíveis;
- avalie corpos de requisição e resposta antes de preservá-los;
- grave evidências reais somente em armazenamento corporativo aprovado;
- defina retenção e controle de acesso para screenshots, vídeos e logs;
- execute `npm run sanitize:check` antes de qualquer publicação;
- não envie evidências para Cypress Cloud ou outro serviço sem autorização.

O Cypress registra a aba controlada pelo teste. Ele não captura nem automatiza
clientes desktop de banco de dados.
